"""Outbound port of end-user feedback (👍/👎) on an agent's answer (ADR-062)."""

from abc import ABC, abstractmethod
from typing import Optional


class FeedbackSink(ABC):
    """Receives an end user's vote on a trace. MemTrace's API is one implementation."""

    @abstractmethod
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
        """Records or replaces a vote (`rating` is 1 or -1)."""

    @abstractmethod
    def delete(self, trace_id: str, *, span_id: Optional[str] = None, end_user_id: Optional[str] = None) -> None:
        """Withdraws a vote. Idempotent."""
