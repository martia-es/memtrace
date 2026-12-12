/** `SpanPort` and `SpanHandle` over an OpenTelemetry tracer provider. */
import { context, SpanStatusCode, trace as otelTrace, type Span, type Tracer } from "@opentelemetry/api";
import type { BasicTracerProvider } from "@opentelemetry/sdk-trace-base";
import { sanitize, type Attributes } from "../../../../domain/attributes.js";
import type { SpanHandle, SpanPort } from "../../../../ports/outbound/tracing.js";

export const TRACER_NAME = "memtrace";

export class OtelSpanHandle implements SpanHandle {
  constructor(readonly span: Span) {}

  get traceId(): string | undefined {
    return this.span.isRecording() ? this.span.spanContext().traceId : undefined;
  }

  setAttributes(attributes: Attributes): void {
    try { this.span.setAttributes(sanitize(attributes)); } catch { /* never throws */ }
  }

  end(error?: unknown): void {
    try {
      if (error === undefined) {
        this.span.setStatus({ code: SpanStatusCode.OK });
      } else {
        const err = error instanceof Error ? error : new Error(String(error));
        this.span.recordException(err);
        this.span.setStatus({ code: SpanStatusCode.ERROR, message: err.message || err.name });
      }
    } finally {
      this.span.end();
    }
  }
}

export class OtelSpanPort implements SpanPort {
  private readonly tracer: Tracer;

  constructor(private readonly provider: BasicTracerProvider) {
    this.tracer = provider.getTracer(TRACER_NAME);
  }

  startSpan(name: string, parent?: SpanHandle): SpanHandle {
    const base = context.active();
    const parentContext = parent instanceof OtelSpanHandle ? otelTrace.setSpan(base, parent.span) : base;
    return new OtelSpanHandle(this.tracer.startSpan(name, {}, parentContext));
  }

  activate<T>(span: SpanHandle, fn: () => T): T {
    return span instanceof OtelSpanHandle ? context.with(otelTrace.setSpan(context.active(), span.span), fn) : fn();
  }

  hasCurrent(): boolean {
    return otelTrace.getSpan(context.active()) !== undefined;
  }

  flush(): Promise<void> {
    return this.provider.forceFlush();
  }

  shutdown(): Promise<void> {
    return this.provider.shutdown();
  }
}
