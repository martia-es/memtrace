import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { context, SpanStatusCode, trace as otelTrace, type Span, type Tracer } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BasicTracerProvider, BatchSpanProcessor, SimpleSpanProcessor, type SpanExporter, type SpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import {
  llmAttributes, retrievedChunks, sanitize, stepInputAttributes, stepOutputAttributes, stepStartAttributes, type Attributes, type LlmCall,
} from "./attributes.js";
import { resolveRevision, settings } from "./config.js";
import { DEFAULT_SENSITIVE_KEYS, Redactor, type RedactHook } from "./redaction.js";
import { CapturePolicy } from "./serialization.js";
import { SanitizingSpanExporter } from "./sanitizingExporter.js";
import { sc, type StepType } from "./semconv.js";
import { noteRetrieved } from "./eval/retrievalScope.js";
import { TracingDiagnostics, type TracingStatus } from "./diagnostics.js";

const TRACER_NAME = "memtrace";
const DEFAULT_ENDPOINT = "http://localhost:4318";

interface Store {
  span?: Span;
  sessionId?: string;
  userId?: string;
}
const storage = new AsyncLocalStorage<Store>();

export interface InitOptions {
  serviceName?: string;
  endpoint?: string;
  headers?: Record<string, string>;
  /** Replaces the OTLP exporter (tests). */
  spanExporter?: SpanExporter;
  /** Hook for personal data with no recognizable shape; runs on every exported span after the built-in masking. */
  redact?: RedactHook;
}

interface Active {
  sweeper?: NodeJS.Timeout;
  provider: BasicTracerProvider;
  tracer: Tracer;
  capture: CapturePolicy;
  diagnostics: TracingDiagnostics;
}
let active: Active | undefined;
let diagnostics = new TracingDiagnostics();

/** Tags spans made by third-party instrumentation with the active `session()` and `user()` ids. */
class SessionSpanProcessor implements SpanProcessor {
  onStart(span: Span): void {
    const { sessionId, userId } = storage.getStore() ?? {};
    // spans made through this SDK already resolve their own conversation and user ids
    const scope = (span as unknown as { instrumentationScope?: { name: string } }).instrumentationScope;
    if (scope?.name === TRACER_NAME) return;
    if (sessionId) span.setAttribute(sc.GEN_AI_CONVERSATION_ID, sessionId);
    if (userId) span.setAttribute(sc.ENDUSER_ID, userId);
  }
  onEnd(): void {}
  forceFlush(): Promise<void> { return Promise.resolve(); }
  shutdown(): Promise<void> { return Promise.resolve(); }
}

function resourceAttributes(serviceName: string): Record<string, string> {
  const attrs: Record<string, string> = { "service.name": serviceName };
  if (settings.serviceVersion) attrs["service.version"] = settings.serviceVersion;
  const { sha, dirty } = resolveRevision();
  if (sha) {
    attrs["vcs.repository.ref.revision"] = sha;
    if (dirty !== undefined) attrs["memtrace.revision.dirty"] = dirty ? "true" : "false";
  }
  if (settings.environment) attrs["deployment.environment.name"] = settings.environment;
  return attrs;
}

function otlpExporter(endpoint: string | undefined, headers: Record<string, string> | undefined): SpanExporter {
  let url = (endpoint ?? settings.otlpEndpoint ?? DEFAULT_ENDPOINT).replace(/\/+$/, "");
  if (!url.endsWith("/v1/traces")) url += "/v1/traces";
  return new OTLPTraceExporter({ url, headers: { ...settings.otlpHeaders, ...headers }, timeoutMillis: settings.exportTimeoutMs });
}

/** Initializes MemTrace. Idempotent and never throws: a second call returns without changing anything. */
export function initTracer(options: InitOptions = {}): void {
  try {
    if (active) return;
    diagnostics = new TracingDiagnostics();
    if (!settings.enabled) { diagnostics.state = "disabled"; return; }
    // Keep an application's existing manager; install a Node manager only when none is registered.
    const manager = new AsyncLocalStorageContextManager().enable();
    if (!context.setGlobalContextManager(manager)) manager.disable();
    const keys = [...new Set([...settings.redactKeys, ...DEFAULT_SENSITIVE_KEYS])];
    const redactor = new Redactor(keys, options.redact);
    const sanitizing = new SanitizingSpanExporter(options.spanExporter ?? otlpExporter(options.endpoint, options.headers), redactor, diagnostics);
    const processor = options.spanExporter
      ? new SimpleSpanProcessor(sanitizing)
      : new BatchSpanProcessor(sanitizing, {
          maxQueueSize: settings.batchMaxQueueSize,
          scheduledDelayMillis: settings.batchScheduleDelayMs,
          maxExportBatchSize: settings.batchMaxExportSize,
          exportTimeoutMillis: settings.exportTimeoutMs,
        });
    const provider = new BasicTracerProvider({
      resource: resourceFromAttributes(resourceAttributes(options.serviceName ?? settings.serviceName)),
      spanProcessors: [new SessionSpanProcessor(), processor],
    });
    const sweeper = setInterval(expireStaleRuns, 60_000);
    sweeper.unref();
    active = {
      sweeper,
      provider,
      tracer: provider.getTracer(TRACER_NAME),
      capture: new CapturePolicy(settings.captureContent, settings.maxContentLength, keys),
      diagnostics,
    };
    diagnostics.state = "active";
  } catch (error) {
    diagnostics.state = "initialization_error";
    diagnostics.lastError = "initialization_failed";
    console.warn("[MemTrace] Could not initialize tracing:", error);
  }
}

/** Whether `initTracer` has run and tracing is on. */
export function isTracing(): boolean {
  return active !== undefined;
}

/** Local lifecycle and export-batch diagnostics; never starts tracing. */
export function tracingStatus(): TracingStatus { return diagnostics.snapshot(); }

/** Sends what is pending and keeps tracing. */
export async function flush(): Promise<void> {
  const current = active;
  const failures = current?.diagnostics.exportFailures;
  try { await current?.provider.forceFlush(); } catch {
    if (current && current.diagnostics.exportFailures === failures) current.diagnostics.lastError = "flush_failed";
  }
}

/** Flushes and stops tracing; `initTracer` can be called again afterwards. */
export async function shutdown(): Promise<void> {
  const current = active;
  active = undefined;
  if (current) current.diagnostics.state = "shutdown";
  if (current?.sweeper) clearInterval(current.sweeper);
  runs.clear();
  for (const hook of shutdownHooks.splice(0)) {
    try { await hook(); } catch { /* never throws */ }
  }
  try { await current?.provider.shutdown(); } catch { /* never throws */ }
}

const shutdownHooks: Array<() => void | Promise<void>> = [];

/** Runs `hook` once, the next time `shutdown()` is called (the prompt registry uses it to stop following tags). */
export function onShutdown(hook: () => void | Promise<void>): void {
  shutdownHooks.push(hook);
}

/** Adds attributes to the step being executed (no-op outside one). Never throws. */
export function annotateCurrent(attributes: Attributes): void {
  const span = storage.getStore()?.span;
  if (span) setAttributes(span, attributes);
}

/** Groups the spans created in `fn` under one conversation (`gen_ai.conversation.id`). */
export function session<T>(sessionId: string, fn: () => T): T {
  return storage.run({ ...storage.getStore(), sessionId }, fn);
}

/** Attributes the spans created in `fn` to one end user (`enduser.id`), to see cost per user. */
export function user<T>(userId: string, fn: () => T): T {
  return storage.run({ ...storage.getStore(), userId }, fn);
}

export function currentUserId(): string | undefined {
  return storage.getStore()?.userId;
}

export function currentSessionId(): string | undefined {
  return storage.getStore()?.sessionId;
}

/** Trace id of the span being executed, to hand to the caller together with the answer. */
export function currentTraceId(): string | undefined {
  const span = storage.getStore()?.span;
  const id = span?.spanContext();
  return id && span?.isRecording() ? id.traceId : undefined;
}

/** What a step callback receives: a way to add attributes to its own span. */
export interface Step {
  setAttributes(attributes: Attributes): void;
}

function setAttributes(span: Span, attributes: Attributes): void {
  try { span.setAttributes(sanitize(attributes)); } catch { /* never throws */ }
}

function endSpan(span: Span, error?: unknown): void {
  try {
    if (error === undefined) {
      span.setStatus({ code: SpanStatusCode.OK });
    } else {
      const err = error instanceof Error ? error : new Error(String(error));
      span.recordException(err);
      span.setStatus({ code: SpanStatusCode.ERROR, message: err.message || err.name });
    }
  } finally {
    span.end();
  }
}

/**
 * Runs `fn` inside a step. Spans created inside it (here or in any async continuation) hang from it.
 * The callback's result (or its rejection) is returned unchanged.
 */
export function withStep<T>(name: string, stepType: StepType, fn: (step: Step) => T, attributes?: Attributes): T {
  const current = active;
  if (!current) return fn({ setAttributes: () => {} });
  let span: Span;
  const store = storage.getStore();
  try {
    const parent = context.active();
    span = current.tracer.startSpan(name, {}, parent);
    setAttributes(span, { ...stepStartAttributes(stepType, store?.sessionId, store?.userId), ...attributes });
  } catch {
    return fn({ setAttributes: () => {} });
  }
  const opened = span;
  const step: Step = { setAttributes: (attrs) => setAttributes(opened, attrs) };
  let result: T;
  try {
    result = context.with(otelTrace.setSpan(context.active(), opened), () =>
      storage.run({ ...store, span: opened }, () => fn(step)));
  } catch (error) {
    endSpan(opened, error);
    throw error;
  }
  if (result instanceof Promise) {
    return result.then(
      (value) => { endSpan(opened); return value; },
      (error) => { endSpan(opened, error); throw error; },
    ) as T;
  }
  endSpan(opened);
  return result;
}

/**
 * Wraps a function so each call is a step; with `MEMTRACE_CAPTURE_CONTENT=true` it records its arguments and result.
 */
export function traceStep<A extends unknown[], R>(
  fn: (...args: A) => R, options: { name?: string; stepType?: StepType } = {},
): (...args: A) => R {
  const name = options.name ?? (fn.name || "step");
  const stepType = options.stepType ?? "chain";
  return (...args: A): R =>
    withStep(name, stepType, (step) => {
      const capture = active?.capture;
      if (capture?.enabled) step.setAttributes(stepInputAttributes(stepType, name, capture.apply(args)));
      const result = fn(...args);
      if (result instanceof Promise) {
        return result.then((value) => {
          if (capture?.enabled) step.setAttributes(stepOutputAttributes(stepType, capture.apply(value)));
          return value;
        }) as R;
      }
      if (capture?.enabled) step.setAttributes(stepOutputAttributes(stepType, capture.apply(result)));
      return result;
    });
}

const documentAdapters: Array<{ matches: (value: unknown) => boolean; convert: (value: any) => unknown }> = [];
/** Register a converter once for a custom document type. */
export function registerDocumentAdapter<T>(matches: (value: unknown) => value is T, convert: (value: T) => unknown): void {
  documentAdapters.push({ matches, convert });
}

/** Wrap a function with a semantic span, keeping its arguments, return value and errors unchanged. */
export function trace<A extends unknown[], R>(
  fn: (...args: A) => R,
  options: { name?: string; type?: StepType; result?: (value: Awaited<R>) => unknown } = {},
): (...args: A) => R {
  const name = options.name ?? (fn.name || "step"), kind = options.type ?? "chain";
  return (...args: A): R => withStep(name, kind, (step) => {
    const policy = active?.capture;
    try { if (kind !== "guardrail" && policy?.enabled) step.setAttributes(stepInputAttributes(kind, name, policy.apply(args))); } catch { /* tracing is best effort */ }
    const finish = (value: Awaited<R>): Awaited<R> => {
      try {
        const semantic = options.result ? options.result(value) : kind === "guardrail" ? {} : value;
        if (kind === "guardrail") {
          if (semantic && typeof semantic === "object" && "blocked" in semantic && typeof semantic.blocked === "boolean") {
            step.setAttributes({ "guardrail.blocked": semantic.blocked });
            if (semantic.blocked) {
              const reason = "reason" in semantic && typeof semantic.reason === "string" ? semantic.reason : undefined;
              withStep("guardrail.blocked", "guardrail.blocked", () => {}, reason ? { "guardrail.check": reason } : {});
            }
          }
        } else if (kind === "retriever") {
          const raw = semantic && typeof semantic === "object" && "documents" in semantic ? semantic.documents : semantic;
          if (Array.isArray(raw)) {
            const docs = raw.map((item) => { const adapter = documentAdapters.find((a) => a.matches(item)); return adapter ? adapter.convert(item) : item; });
            if (docs.every((item) => typeof item === "string" || (item && typeof item === "object" && ["text", "content", "pageContent", "page_content"].some((key) => key in item)))) recordRetrievedChunks(docs);
            else step.setAttributes({ [sc.MEMTRACE_RETRIEVER_DOCUMENTS]: raw.length });
          }
        } else if (policy?.enabled) step.setAttributes(stepOutputAttributes(kind, policy.apply(value)));
      } catch { console.warn(`[MemTrace] Could not record trace result for ${name}`); }
      return value;
    };
    const value = fn(...args);
    return value instanceof Promise ? value.then(finish) as R : finish(value as Awaited<R>) as R;
  });
}

export interface LlmCallOptions extends Omit<LlmCall, "provider" | "model"> {
  inputMessages?: unknown[];
  outputMessages?: unknown[];
  attributes?: Attributes;
}

/** Records the standardized GenAI attributes on the current step. Never throws. */
export function traceLlmCall(provider: string, model: string, options: LlmCallOptions = {}): void {
  try {
    const current = active;
    const span = storage.getStore()?.span;
    if (!current || !span) return;
    const { inputMessages, outputMessages, attributes, ...call } = options;
    setAttributes(span, {
      ...llmAttributes({ ...call, provider, model }, current.capture.apply(inputMessages), current.capture.apply(outputMessages)),
      ...attributes,
    });
  } catch { /* never throws */ }
}

/**
 * Annotates the current (retriever) step with the chunks it returned (ADR-044): the count always, the text only when content
 * capture is on. Also hands them to the evaluation running this task, so retrieval metrics can score them (ADR-045).
 */
export function recordRetrievedChunks(documents: unknown): void {
  try {
    const chunks = retrievedChunks(documents);
    noteRetrieved(chunks);
    const span = storage.getStore()?.span;
    if (active && span) {
      setAttributes(span, { [sc.MEMTRACE_RETRIEVER_DOCUMENTS]: chunks.length, [sc.MEMTRACE_RETRIEVER_CHUNKS]: active.capture.apply(chunks) });
    }
  } catch { /* never throws */ }
}

// ----- runs: spans opened and closed by callbacks, identified by an id (LangChain.js, OpenAI Agents...) -----

interface Run { span: Span; startedAt: number }
const runs = new Map<string, Run>();

export interface StartRunOptions {
  /** Your own id for the run; one is generated when omitted. */
  runId?: string;
  /** Parent run still in flight; otherwise the active OpenTelemetry span, then the current step. */
  parentRunId?: string;
  attributes?: Attributes;
}

/**
 * Opens a span that is closed later with `endRun(runId)`, for frameworks that report start and end through callbacks. Returns the
 * run id. Never throws: if the span cannot be opened, `endRun` does nothing. At most `MEMTRACE_MAX_ACTIVE_RUNS` are open at once.
 */
export function startRun(name: string, stepType: StepType = "chain", options: StartRunOptions = {}): string {
  const runId = options.runId ?? randomUUID();
  try {
    const current = active;
    if (!current || runs.size >= settings.maxActiveRuns) return runId;
    const store = storage.getStore();
    const parent = (options.parentRunId ? runs.get(options.parentRunId)?.span : undefined)
      ?? otelTrace.getSpan(context.active()) ?? store?.span;
    const parentContext = parent ? otelTrace.setSpan(context.active(), parent) : context.active();
    const span = current.tracer.startSpan(name, {}, parentContext);
    setAttributes(span, { ...stepStartAttributes(stepType, store?.sessionId, store?.userId), ...options.attributes });
    runs.set(runId, { span, startedAt: Date.now() });
  } catch { /* never throws */ }
  return runId;
}

/** Adds attributes to a run in flight. */
export function annotateRun(runId: string, attributes: Attributes): void {
  const run = runs.get(runId);
  if (run) setAttributes(run.span, attributes);
}

/** Closes a run: OK, or ERROR if `error` is given. Unknown ids are ignored. */
export function endRun(runId: string, options: { error?: unknown; attributes?: Attributes } = {}): void {
  const run = runs.get(runId);
  if (!run) return;
  runs.delete(runId);
  try {
    if (options.attributes) setAttributes(run.span, options.attributes);
  } finally {
    endSpan(run.span, options.error);
  }
}

/** Ends the runs that exceeded the TTL (end callbacks that never arrived), marking them `memtrace.span.expired`. */
export function expireStaleRuns(now = Date.now()): void {
  const limit = settings.spanTtlSeconds * 1000;
  for (const [runId, run] of runs) {
    if (now - run.startedAt > limit) {
      runs.delete(runId);
      try { run.span.setAttribute(sc.MEMTRACE_SPAN_EXPIRED, true); } finally { endSpan(run.span); }
    }
  }
}

/** Number of runs in flight (tests, diagnostics). */
export function activeRuns(): number {
  return runs.size;
}

/** Content filtered by the capture policy (`MEMTRACE_CAPTURE_CONTENT`): bounded, masked JSON text, or `undefined` when capture is off. For integrations. */
export function capture(payload: unknown): string | undefined {
  return active?.capture.apply(payload);
}

/** Whether content capture is on. For integrations that skip building a payload nobody will record. */
export function capturesContent(): boolean {
  return active?.capture.enabled ?? false;
}
