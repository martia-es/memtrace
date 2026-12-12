"""One root span (`eval.item`) per evaluated item: its trace id links the run to latency, tokens and cost."""

from contextlib import contextmanager
from typing import Any, Iterator, Optional

from memtrace.domain.evaluation import EvalItem
from memtrace.domain.model import StepType
from memtrace.ports.inbound.tracing import Tracing


def item_scope(service: Optional[Tracing]) -> Optional[Any]:
    """The scope factory `run_experiment` wraps each item in, or `None` when tracing is off."""
    if service is None:
        return None

    @contextmanager
    def scope(item: EvalItem) -> Iterator[Optional[str]]:
        with service.step("eval.item", StepType.CHAIN):
            yield service.current_trace_id()

    return scope
