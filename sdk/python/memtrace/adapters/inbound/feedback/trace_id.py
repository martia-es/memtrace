"""`current_trace_id`: the id a vote is linked to."""

from typing import Optional

from memtrace.dependency_container import active_service


def current_trace_id() -> Optional[str]:
    """Trace id of the span being executed, to return it to the caller together with the answer.

    `None` when there is no active span or tracing is off (nothing to link a vote to).
    """
    service = active_service()
    return service.current_trace_id() if service is not None else None
