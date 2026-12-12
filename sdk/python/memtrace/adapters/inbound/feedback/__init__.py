"""End-user feedback: send a 👍/👎 about an agent's answer and link it to the trace that produced it (ADR-062).

The trace id is the key (the same one the dashboard shows), so the agent only has to hand it to its UI
(`current_trace_id()` while answering) and give it back when the person votes (`feedback(...)`)::

    with trace_step_context("conversation_turn", step_type="chain"):
        reply = run_agent(message)
        trace_id = memtrace.current_trace_id()      # return it with the reply

    memtrace.feedback(trace_id, "up")                # later, when the person clicks 👍

Needs `pip install 'memtrace-ai[eval]'`, `MEMTRACE_API_URL` (with the experiment id) and `MEMTRACE_API_KEY`.
"""

from memtrace.adapters.inbound.feedback.trace_id import current_trace_id
from memtrace.adapters.inbound.feedback.votes import feedback, retract_feedback
from memtrace.adapters.outbound.noop.feedback import NoopFeedbackSink
from memtrace.domain.feedback import Rating
from memtrace.ports.outbound.feedback import FeedbackSink

__all__ = [
    "Rating",
    "current_trace_id",
    "feedback",
    "retract_feedback",
    "FeedbackSink",
    "NoopFeedbackSink",
]
