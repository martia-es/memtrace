/** Inbound port: what the functions the user calls need from tracing. The composition root plugs the implementation in. */
import type { Attributes, LlmCall } from "../../domain/attributes.js";
import type { StepType } from "../../domain/semconv.js";
import type { TracingStatus } from "../../domain/tracing.js";

/** What a step callback receives: a way to add attributes to its own span. */
export interface Step {
  setAttributes(attributes: Attributes): void;
}

export interface LlmCallOptions extends Omit<LlmCall, "provider" | "model"> {
  inputMessages?: unknown[];
  outputMessages?: unknown[];
  attributes?: Attributes;
}

export interface StartRunOptions {
  /** Your own id for the run; one is generated when omitted. */
  runId?: string;
  /** Parent run still in flight; otherwise the active OpenTelemetry span, then the current step. */
  parentRunId?: string;
  attributes?: Attributes;
}

export interface Tracing {
  isTracing(): boolean;
  status(): TracingStatus;
  flush(): Promise<void>;
  shutdown(): Promise<void>;
  onShutdown(hook: () => void | Promise<void>): void;
  withStep<T>(name: string, stepType: StepType, fn: (step: Step) => T, attributes?: Attributes): T;
  annotateCurrent(attributes: Attributes): void;
  currentTraceId(): string | undefined;
  traceLlmCall(provider: string, model: string, options?: LlmCallOptions): void;
  recordRetrievedChunks(documents: unknown): void;
  startRun(name: string, stepType?: StepType, options?: StartRunOptions): string;
  annotateRun(runId: string, attributes: Attributes): void;
  endRun(runId: string, options?: { error?: unknown; attributes?: Attributes }): void;
  expireStaleRuns(now?: number): void;
  activeRuns(): number;
  capture(payload: unknown): string | undefined;
  capturesContent(): boolean;
}

let registered: Tracing | undefined;

export function registerTracing(tracing: Tracing): void {
  registered = tracing;
}

export function getTracing(): Tracing {
  if (!registered) throw new Error("MemTrace tracing is not wired: import from \"@memtrace-ai/sdk\"");
  return registered;
}
