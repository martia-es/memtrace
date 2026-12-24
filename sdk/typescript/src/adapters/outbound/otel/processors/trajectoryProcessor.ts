import { SpanStatusCode } from "@opentelemetry/api";
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { spanFinished, spanStarted } from "../../../../application/evaluation/trajectoryCapture.js";

/** Hands every span to the running evaluation item, if any. Nothing is kept outside an experiment. */
export class TrajectorySpanProcessor implements SpanProcessor {
  onStart(span: Span): void {
    spanStarted(span.spanContext().spanId, span.parentSpanContext?.spanId);
  }
  onEnd(span: ReadableSpan): void {
    const [seconds, nanos] = span.startTime;
    spanFinished(span.spanContext().spanId, span.attributes, seconds * 1e9 + nanos, span.status.code === SpanStatusCode.ERROR);
  }
  forceFlush(): Promise<void> { return Promise.resolve(); }
  shutdown(): Promise<void> { return Promise.resolve(); }
}
