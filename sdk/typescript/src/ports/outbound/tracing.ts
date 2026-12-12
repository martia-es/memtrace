/** Outbound port: what the application needs from a tracing backend. */
import type { Attributes } from "../../domain/attributes.js";

export interface SpanHandle {
  /** Trace id (32 hex chars) while the span records, else `undefined`. */
  readonly traceId: string | undefined;
  setAttributes(attributes: Attributes): void;
  /** Ends the span; with `error` it is marked as failed. */
  end(error?: unknown): void;
}

export interface SpanPort {
  /** With no `parent` the span hangs from the current one, if any. */
  startSpan(name: string, parent?: SpanHandle): SpanHandle;
  /** Runs `fn` with `span` as the current span (without ending it). */
  activate<T>(span: SpanHandle, fn: () => T): T;
  hasCurrent(): boolean;
  flush(): Promise<void>;
  shutdown(): Promise<void>;
}
