from contextlib import nullcontext
from typing import Any, ContextManager, Mapping, Optional

from memtrace.ports.outbound.feedback import FeedbackSink
from memtrace.ports.outbound.tracing import SpanHandle, SpanPort


class NoopSpanHandle(SpanHandle):
    trace_id: Optional[str] = None

    def set_attributes(self, attributes: Mapping[str, Any]) -> None:
        pass

    def end(self, error: Optional[BaseException] = None) -> None:
        pass


class NoopSpanPort(SpanPort):
    """Null Object: injected when MemTrace is disabled or the backend is unavailable."""

    def start_span(self, name: str, attributes: Mapping[str, Any], parent: Optional[SpanHandle] = None) -> SpanHandle:
        return NoopSpanHandle()

    def activate(self, span: SpanHandle) -> ContextManager[None]:
        return nullcontext()

    def current(self) -> Optional[SpanHandle]:
        return None

    @property
    def tracer_provider(self) -> Any:
        return None

    def flush(self, timeout_millis: int = 30000) -> bool:
        return True

    def shutdown(self) -> None:
        pass


class NoopFeedbackSink(FeedbackSink):
    """Accepts every vote and keeps none: for tests, or when there is no MemTrace API to send them to."""

    def post(
        self,
        trace_id: str,
        rating: int,
        *,
        comment: Optional[str] = None,
        span_id: Optional[str] = None,
        end_user_id: Optional[str] = None,
        external_message_id: Optional[str] = None,
    ) -> None:
        pass

    def delete(self, trace_id: str, *, span_id: Optional[str] = None, end_user_id: Optional[str] = None) -> None:
        pass
