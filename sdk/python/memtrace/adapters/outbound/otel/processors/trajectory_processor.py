from typing import Optional

from opentelemetry.context import Context
from opentelemetry.sdk.trace import ReadableSpan, Span, SpanProcessor
from opentelemetry.trace import StatusCode

from memtrace.application.evaluation.trajectory_capture import span_finished, span_started


class TrajectorySpanProcessor(SpanProcessor):
    """Hands every span to the running evaluation item, if any. Nothing is kept outside an experiment."""

    def on_start(self, span: Span, parent_context: Optional[Context] = None) -> None:
        span_context = span.get_span_context()
        if span_context is not None:
            span_started(span_context.span_id, span.parent.span_id if span.parent else None)

    def on_end(self, span: ReadableSpan) -> None:
        span_context = span.get_span_context()
        if span_context is not None:
            span_finished(
                span_context.span_id,
                span.attributes or {},
                start=span.start_time or 0,
                failed=span.status.status_code is StatusCode.ERROR,
            )

    def force_flush(self, timeout_millis: int = 30000) -> bool:
        return True
