"""`feedback` / `retract_feedback`: an end user's vote on an answer."""

from typing import Any, Optional

from memtrace.domain.feedback import Rating, rating_value
from memtrace.ports.outbound.feedback import FeedbackSink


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
    value = rating_value(rating)
    _sink_or_api(sink, base_url, api_key, transport).post(
        trace_id,
        value,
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
    _sink_or_api(sink, base_url, api_key, transport).delete(trace_id, span_id=span_id, end_user_id=end_user_id)


def _sink_or_api(
    sink: Optional[FeedbackSink], base_url: Optional[str], api_key: Optional[str], transport: Optional[Any]
) -> FeedbackSink:
    from memtrace.adapters.outbound.http.feedback_sink import HttpFeedbackSink

    return sink or HttpFeedbackSink(base_url, api_key, transport=transport)
