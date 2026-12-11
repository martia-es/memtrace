"""Inbound port: the tracing use cases that decorators and framework integrations drive.

Inbound adapters depend on this protocol, never on the concrete service nor on the composition root.
The composition root plugs the real implementation in with `register_tracing`.
"""

import uuid
from abc import ABC, abstractmethod
from typing import Any, Callable, ContextManager, Mapping, Optional, Sequence, Union

from memtrace.domain.model import LlmCall, StepType


class Tracing(ABC):
    @property
    @abstractmethod
    def tracer_provider(self) -> Any: ...

    @property
    @abstractmethod
    def captures_content(self) -> bool: ...

    @property
    @abstractmethod
    def max_content_length(self) -> int: ...

    @abstractmethod
    def capture(self, payload: Any) -> Optional[str]: ...

    @abstractmethod
    def start_run(
        self,
        name: str,
        step_type: Union[StepType, str] = StepType.CHAIN,
        run_id: Optional[uuid.UUID] = None,
        parent_run_id: Optional[uuid.UUID] = None,
        attributes: Optional[Mapping[str, Any]] = None,
    ) -> uuid.UUID: ...

    @abstractmethod
    def end_run(
        self,
        run_id: uuid.UUID,
        error: Optional[BaseException] = None,
        attributes: Optional[Mapping[str, Any]] = None,
    ) -> None: ...

    @abstractmethod
    def annotate_run(self, run_id: Optional[uuid.UUID], attributes: Mapping[str, Any]) -> None: ...

    @abstractmethod
    def annotate_current(self, attributes: Mapping[str, Any]) -> None: ...

    @abstractmethod
    def current_trace_id(self) -> Optional[str]: ...

    @abstractmethod
    def step(
        self,
        name: str,
        step_type: Union[StepType, str] = StepType.CHAIN,
        attributes: Optional[Mapping[str, Any]] = None,
    ) -> ContextManager[Optional[uuid.UUID]]: ...

    @abstractmethod
    def record_llm_call(
        self,
        call: LlmCall,
        input_messages: Optional[Sequence[Any]] = None,
        output_messages: Optional[Sequence[Any]] = None,
        extra_attributes: Optional[Mapping[str, Any]] = None,
    ) -> None: ...

    @abstractmethod
    def record_retrieved_chunks(self, documents: Sequence[Any]) -> None: ...

    @abstractmethod
    def flush(self, timeout_millis: int = 30000) -> bool: ...

    @abstractmethod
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
