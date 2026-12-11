"""Context for tracing a conversation turn."""

from contextlib import contextmanager, nullcontext
from dataclasses import dataclass
from typing import Iterator, Optional

from memtrace.application.context import session, user
from memtrace.application.tracing_service import TracingService
from memtrace.dependency_container import get_service


@dataclass(frozen=True)
class Turn:
    trace_id: Optional[str]


@contextmanager
def turn(
    session_id: str,
    *,
    user_id: Optional[str] = None,
    name: str = "conversation_turn",
    service: Optional[TracingService] = None,
) -> Iterator[Turn]:
    """Trace a turn in a conversation. Its ID is None if a span could not be opened."""
    svc = service or get_service()
    with session(session_id), user(user_id) if user_id is not None else nullcontext():
        with svc.step(name, "chain") as run_id:
            yield Turn(trace_id=svc.current_trace_id() if run_id is not None else None)
