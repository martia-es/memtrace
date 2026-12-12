/** The tracing use cases. Without a started session every method is a harmless no-op; none of them ever throws into the agent. */
import { randomUUID } from "node:crypto";
import { llmAttributes, retrievedChunks, stepStartAttributes, type Attributes } from "../../domain/attributes.js";
import { sc, type StepType } from "../../domain/semconv.js";
import type { CapturePolicy } from "../../domain/serialization.js";
import type { LlmCallOptions, StartRunOptions, Step, Tracing } from "../../ports/inbound/tracing.js";
import type { SpanHandle, SpanPort } from "../../ports/outbound/tracing.js";
import { noteRetrieved } from "../evaluation/retrievalCapture.js";
import { settings } from "../settings.js";
import { storage } from "./context.js";
import { TracingDiagnostics } from "./diagnostics.js";
import { RunRegistry } from "./runRegistry.js";

export interface TracingSession {
  spans: SpanPort;
  capture: CapturePolicy;
  diagnostics: TracingDiagnostics;
}

const NOOP_STEP: Step = { setAttributes: () => {} };

export class TracingService implements Tracing {
  private active?: TracingSession & { sweeper: NodeJS.Timeout };
  private diagnostics = new TracingDiagnostics();
  private readonly runs = new RunRegistry();
  private readonly shutdownHooks: Array<() => void | Promise<void>> = [];

  /** Starts a session built by `open`. A second call changes nothing; a failure to open leaves tracing off. */
  start(open: (diagnostics: TracingDiagnostics) => TracingSession): void {
    try {
      if (this.active) return;
      this.diagnostics = new TracingDiagnostics();
      if (!settings.enabled) { this.diagnostics.state = "disabled"; return; }
      const session = open(this.diagnostics);
      const sweeper = setInterval(() => this.expireStaleRuns(), 60_000);
      sweeper.unref();
      this.active = { ...session, sweeper };
      this.diagnostics.state = "active";
    } catch (error) {
      this.diagnostics.state = "initialization_error";
      this.diagnostics.lastError = "initialization_failed";
      console.warn("[MemTrace] Could not initialize tracing:", error);
    }
  }

  isTracing(): boolean { return this.active !== undefined; }

  status() { return this.diagnostics.snapshot(); }

  async flush(): Promise<void> {
    const current = this.active;
    const failures = current?.diagnostics.exportFailures;
    try { await current?.spans.flush(); } catch {
      if (current && current.diagnostics.exportFailures === failures) current.diagnostics.lastError = "flush_failed";
    }
  }

  async shutdown(): Promise<void> {
    const current = this.active;
    this.active = undefined;
    if (current) current.diagnostics.state = "shutdown";
    if (current) clearInterval(current.sweeper);
    this.runs.clear();
    for (const hook of this.shutdownHooks.splice(0)) {
      try { await hook(); } catch { /* never throws */ }
    }
    try { await current?.spans.shutdown(); } catch { /* never throws */ }
  }

  onShutdown(hook: () => void | Promise<void>): void {
    this.shutdownHooks.push(hook);
  }

  withStep<T>(name: string, stepType: StepType, fn: (step: Step) => T, attributes?: Attributes): T {
    const current = this.active;
    if (!current) return fn(NOOP_STEP);
    let opened: SpanHandle;
    const store = storage.getStore();
    try {
      opened = current.spans.startSpan(name);
      opened.setAttributes({ ...stepStartAttributes(stepType, store?.sessionId, store?.userId), ...attributes });
    } catch {
      return fn(NOOP_STEP);
    }
    const step: Step = { setAttributes: (attrs) => opened.setAttributes(attrs) };
    let result: T;
    try {
      result = current.spans.activate(opened, () => storage.run({ ...store, span: opened }, () => fn(step)));
    } catch (error) {
      opened.end(error);
      throw error;
    }
    if (result instanceof Promise) {
      return result.then(
        (value) => { opened.end(); return value; },
        (error) => { opened.end(error); throw error; },
      ) as T;
    }
    opened.end();
    return result;
  }

  annotateCurrent(attributes: Attributes): void {
    storage.getStore()?.span?.setAttributes(attributes);
  }

  currentTraceId(): string | undefined {
    return storage.getStore()?.span?.traceId;
  }

  traceLlmCall(provider: string, model: string, options: LlmCallOptions = {}): void {
    try {
      const current = this.active;
      const span = storage.getStore()?.span;
      if (!current || !span) return;
      const { inputMessages, outputMessages, attributes, ...call } = options;
      span.setAttributes({
        ...llmAttributes({ ...call, provider, model }, current.capture.apply(inputMessages), current.capture.apply(outputMessages)),
        ...attributes,
      });
    } catch { /* never throws */ }
  }

  /**
   * The chunks a retriever step returned (ADR-044): the count always, the text only when content capture is on. Also hands them
   * to the evaluation running this task, so retrieval metrics can score them (ADR-045).
   */
  recordRetrievedChunks(documents: unknown): void {
    try {
      const chunks = retrievedChunks(documents);
      noteRetrieved(chunks);
      const span = storage.getStore()?.span;
      if (this.active && span) {
        span.setAttributes({ [sc.MEMTRACE_RETRIEVER_DOCUMENTS]: chunks.length, [sc.MEMTRACE_RETRIEVER_CHUNKS]: this.active.capture.apply(chunks) });
      }
    } catch { /* never throws */ }
  }

  /** At most `MEMTRACE_MAX_ACTIVE_RUNS` are open at once; if the span cannot be opened, `endRun` does nothing. */
  startRun(name: string, stepType: StepType = "chain", options: StartRunOptions = {}): string {
    const runId = options.runId ?? randomUUID();
    try {
      const current = this.active;
      if (!current || this.runs.size >= settings.maxActiveRuns) return runId;
      const store = storage.getStore();
      const parent = (options.parentRunId ? this.runs.get(options.parentRunId) : undefined)
        ?? (current.spans.hasCurrent() ? undefined : store?.span);
      const span = current.spans.startSpan(name, parent);
      span.setAttributes({ ...stepStartAttributes(stepType, store?.sessionId, store?.userId), ...options.attributes });
      this.runs.add(runId, span);
    } catch { /* never throws */ }
    return runId;
  }

  annotateRun(runId: string, attributes: Attributes): void {
    this.runs.get(runId)?.setAttributes(attributes);
  }

  endRun(runId: string, options: { error?: unknown; attributes?: Attributes } = {}): void {
    const span = this.runs.take(runId);
    if (!span) return;
    try {
      if (options.attributes) span.setAttributes(options.attributes);
    } finally {
      span.end(options.error);
    }
  }

  expireStaleRuns(now = Date.now()): void {
    this.runs.expire(now, settings.spanTtlSeconds * 1000);
  }

  activeRuns(): number { return this.runs.size; }

  capture(payload: unknown): string | undefined {
    return this.active?.capture.apply(payload);
  }

  capturesContent(): boolean {
    return this.active?.capture.enabled ?? false;
  }
}
