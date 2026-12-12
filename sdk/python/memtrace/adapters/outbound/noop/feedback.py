from typing import Optional

from memtrace.ports.outbound.feedback import FeedbackSink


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
