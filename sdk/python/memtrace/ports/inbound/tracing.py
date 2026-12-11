"""Inbound port: the tracing use cases that decorators and framework integrations drive.

Inbound adapters depend on this protocol, never on the concrete service nor on the composition root.
The composition root plugs the real implementation in with `register_tracing`.
"""

import uuid
from typing import Any, Callable, ContextManager, Mapping, Optional, Protocol, Sequence, Union

from memtrace.domain.model import LlmCall, StepType


class Tracing(Protocol):
    @property
    def tracer_provider(self) -> Any: ...

    @property
    def captures_content(self) -> bool: ...

    @property
    def max_content_length(self) -> int: ...

    def capture(self, payload: Any) -> Optional[str]: ...

    def start_run(
        self,
        name: str,
        step_type: Union[StepType, str] = StepType.CHAIN,
        run_id: Optional[uuid.UUID] = None,
        parent_run_id: Optional[uuid.UUID] = None,
        attributes: Optional[Mapping[str, Any]] = None,
    ) -> uuid.UUID: ...

    def end_run(
        self,
        run_id: uuid.UUID,
        error: Optional[BaseException] = None,
        attributes: Optional[Mapping[str, Any]] = None,
    ) -> None: ...

    def annotate_run(self, run_id: Optional[uuid.UUID], attributes: Mapping[str, Any]) -> None: ...

    def annotate_current(self, attributes: Mapping[str, Any]) -> None: ...

    def current_trace_id(self) -> Optional[str]: ...

    def step(
        self,
        name: str,
        step_type: Union[StepType, str] = StepType.CHAIN,
        attributes: Optional[Mapping[str, Any]] = None,
    ) -> ContextManager[Optional[uuid.UUID]]: ...

    def record_llm_call(
        self,
        call: LlmCall,
        input_messages: Optional[Sequence[Any]] = None,
        output_messages: Optional[Sequence[Any]] = None,
        extra_attributes: Optional[Mapping[str, Any]] = None,
    ) -> None: ...

    def record_retrieved_chunks(self, documents: Sequence[Any]) -> None: ...

    def flush(self, timeout_millis: int = 30000) -> bool: ...

    def shutdown(self) -> None: ...


_get: Optional[Callable[[], Tracing]] = None
_active: Optional[Callable[[], Optional[Tracing]]] = None


def register_tracing(get: Callable[[], Tracing], active: Callable[[], Optional[Tracing]]) -> None:
    """Called once by the composition root: `get` initializes on demand, `active` never does."""
    global _get, _active
    _get, _active = get, active


def get_tracing() -> Tracing:
    """The tracing use cases, initialized from the environment if `init_tracer` was not called."""
    if _get is None:
        raise RuntimeError("MemTrace is not composed: import `memtrace` before using its adapters.")
    return _get()


def active_tracing() -> Optional[Tracing]:
    """The tracing use cases only if `init_tracer` already ran: never initializes anything as a side effect."""
    return _active() if _active is not None else None
