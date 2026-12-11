import logging
from typing import Any, Optional, Union

from memtrace.dependency_container import active_service
from memtrace.ports.outbound.feedback import FeedbackSink

logger = logging.getLogger("memtrace")

Rating = Union[int, str]
_RATINGS = {"up": 1, "down": -1, 1: 1, -1: -1}


def _http_sink(base_url: Optional[str], api_key: Optional[str], transport: Optional[Any]) -> FeedbackSink:
    from memtrace.adapters.outbound.http.feedback_sink import HttpFeedbackSink

    return HttpFeedbackSink(base_url, api_key, transport=transport)


def current_trace_id() -> Optional[str]:
    """Trace id of the span being executed, to return it to the caller together with the answer.

    `None` when there is no active span or tracing is off (nothing to link a vote to).
    """
    service = active_service()
    return service.current_trace_id() if service is not None else None


def feedback(
    trace_id: str,
    rating: Rating,
    *,
    comment: Optional[str] = None,
    span_id: Optional[str] = None,
    end_user_id: Optional[str] = None,
    external_message_id: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
    sink: Optional[FeedbackSink] = None,
) -> None:
    """Records (or changes) an end user's vote on the answer of `trace_id`.

    `rating`: `"up"` / `1` or `"down"` / `-1`. `end_user_id` is a pseudonym you choose: the same person voting
    again on the same answer *replaces* their vote; without it the vote is anonymous (one per trace).
    `span_id` rates one step instead of the whole answer. `external_message_id` is your own message id, kept
    as metadata. `sink` replaces MemTrace's API (any `FeedbackSink`, e.g. `NoopFeedbackSink` in tests). Raises
    `httpx.HTTPStatusError` if MemTrace rejects it (unknown trace, bad rating).
    """
    if rating not in _RATINGS:
        raise ValueError("rating must be 'up', 'down', 1 or -1")
    (sink or _http_sink(base_url, api_key, transport)).post(
        trace_id,
        _RATINGS[rating],
        comment=comment,
        span_id=span_id,
        end_user_id=end_user_id,
        external_message_id=external_message_id,
    )


def retract_feedback(
    trace_id: str,
    *,
    span_id: Optional[str] = None,
    end_user_id: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
    sink: Optional[FeedbackSink] = None,
) -> None:
    """Withdraws an end user's vote (the one for `end_user_id`, or the anonymous one). Idempotent."""
    (sink or _http_sink(base_url, api_key, transport)).delete(trace_id, span_id=span_id, end_user_id=end_user_id)
