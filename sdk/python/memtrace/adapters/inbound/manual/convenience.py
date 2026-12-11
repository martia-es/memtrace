"""Small building blocks for tracing a conversation, checks and retrieval."""

from contextlib import contextmanager, nullcontext
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Iterator, Optional, Sequence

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


class Guardrail:
    def __init__(self, service: TracingService) -> None:
        self._service = service

    def _blocked(self, name: str) -> None:
        with self._service.step("guardrail.blocked", "guardrail.blocked", {"guardrail.check": name}):
            pass

    def check(self, name: str, fn: Callable[..., bool], *args: Any, **kwargs: Any) -> bool:
        """Call a check: True means blocked. Inputs and outputs are not captured."""
        with self._service.step(f"guardrail.{name}", f"guardrail.{name}"):
            blocked = fn(*args, **kwargs)
        if blocked:
            self._blocked(name)
        return blocked

    async def acheck(self, name: str, fn: Callable[..., Awaitable[bool]], *args: Any, **kwargs: Any) -> bool:
        """Async version of check; errors and cancellations propagate."""
        with self._service.step(f"guardrail.{name}", f"guardrail.{name}"):
            blocked = await fn(*args, **kwargs)
        if blocked:
            self._blocked(name)
        return blocked


@contextmanager
def guardrail(name: str = "input_guardrail", *, service: Optional[TracingService] = None) -> Iterator[Guardrail]:
    """Group explicit checks under a span without recording their arguments."""
    svc = service or get_service()
    with svc.step(name, "chain"):
        yield Guardrail(svc)


class Retrieval:
    def __init__(self, service: TracingService) -> None:
        self._service = service

    def record(self, documents: Sequence[Any]) -> None:
        """Record retrieved documents; their contents follow the SDK capture policy."""
        self._service.record_retrieved_chunks(documents)


@contextmanager
def retrieval(name: str, *, service: Optional[TracingService] = None) -> Iterator[Retrieval]:
    """Create a retriever span and expose record() for the documents returned."""
    svc = service or get_service()
    with svc.step(name, "retriever"):
        yield Retrieval(svc)
