/** Manual steps, and runs opened and closed by callbacks. */
import type { Attributes } from "../../../domain/attributes.js";
import type { StepType } from "../../../domain/semconv.js";
import { getTracing, type StartRunOptions, type Step } from "../../../ports/inbound/tracing.js";

/**
 * Runs `fn` inside a step. Spans created inside it (here or in any async continuation) hang from it.
 * The callback's result (or its rejection) is returned unchanged.
 */
export function withStep<T>(name: string, stepType: StepType, fn: (step: Step) => T, attributes?: Attributes): T {
  return getTracing().withStep(name, stepType, fn, attributes);
}

/** Adds attributes to the step being executed (no-op outside one). Never throws. */
export function annotateCurrent(attributes: Attributes): void {
  getTracing().annotateCurrent(attributes);
}

/** Trace id of the span being executed, to hand to the caller together with the answer. */
export function currentTraceId(): string | undefined {
  return getTracing().currentTraceId();
}

/** Opens a span that is closed later with `endRun(runId)`, for frameworks that report start and end through callbacks. */
export function startRun(name: string, stepType: StepType = "chain", options: StartRunOptions = {}): string {
  return getTracing().startRun(name, stepType, options);
}

/** Adds attributes to a run in flight. */
export function annotateRun(runId: string, attributes: Attributes): void {
  getTracing().annotateRun(runId, attributes);
}

/** Closes a run: OK, or ERROR if `error` is given. Unknown ids are ignored. */
export function endRun(runId: string, options: { error?: unknown; attributes?: Attributes } = {}): void {
  getTracing().endRun(runId, options);
}

/** Ends the runs that exceeded the TTL, marking them `memtrace.span.expired`. */
export function expireStaleRuns(now = Date.now()): void {
  getTracing().expireStaleRuns(now);
}

/** Number of runs in flight (tests, diagnostics). */
export function activeRuns(): number {
  return getTracing().activeRuns();
}

/** Content filtered by the capture policy (`MEMTRACE_CAPTURE_CONTENT`), or `undefined` when capture is off. For integrations. */
export function capture(payload: unknown): string | undefined {
  return getTracing().capture(payload);
}

/** Whether content capture is on. For integrations that skip building a payload nobody will record. */
export function capturesContent(): boolean {
  return getTracing().capturesContent();
}
