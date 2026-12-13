"""`trace`, `trace_step` and `trace_step_context`: instrument a function or a block."""

import functools
import inspect
import logging
from contextlib import AbstractContextManager
from typing import Any, Callable, Dict, Optional, Union

from memtrace.adapters.inbound.tracing.documents import as_documents
from memtrace.domain.attributes import step_input_attributes, step_output_attributes
from memtrace.domain.model import StepType
from memtrace.ports.inbound.tracing import Tracing, get_tracing

logger = logging.getLogger("memtrace")


def trace(
    _func=None,
    *,
    type: str = "chain",
    name: Optional[str] = None,
    result: Optional[Callable[[Any], Any]] = None,
    service: Optional[Tracing] = None,
):
    """Trace a function. Retriever returns are recorded automatically; guardrail results can be interpreted with `result`.

    The extractor and document adapters affect observability only: their errors never alter the function's return value.
    Guardrail inputs and outputs are never captured automatically.
    """

    def on_result(svc: Tracing, run_id: Any, value: Any) -> None:
        _record_result(svc, run_id, type, value, result)

    records_input = not (type == "guardrail" or type.startswith("guardrail."))

    def decorate(func):
        return _traced(func, name or func.__name__, type, service, records_input, on_result)

    return decorate(_func) if _func is not None else decorate


def trace_step_context(
    name: str,
    step_type: Union[StepType, str] = StepType.CHAIN,
    attributes: Optional[Dict[str, Any]] = None,
    *,
    service: Optional[Tracing] = None,
) -> AbstractContextManager:
    """Instruments a block; spans created inside it (including those of LangChain or of
    auto-instrumented libraries) hang from it. Yields the `run_id`.

    `service` selects an explicit tracer (from `init_tracer`); by default the global one is used.
    """
    return (service or get_tracing()).step(name, step_type, attributes)


def trace_step(
    name: Optional[str] = None,
    step_type: Union[StepType, str] = StepType.CHAIN,
    *,
    service: Optional[Tracing] = None,
):
    """Decorator for sync or async functions and methods of agents and tools.

    Unless MEMTRACE_CAPTURE_CONTENT=false it also records the arguments and the return value.
    `service` selects an explicit tracer; by default the global one is used.
    """

    def on_result(svc: Tracing, run_id: Any, value: Any) -> None:
        svc.annotate_run(run_id, step_output_attributes(step_type, svc.capture(value)))

    def decorate(func):
        return _traced(func, name or func.__name__, step_type, service, True, on_result)

    return decorate


def _traced(
    func: Callable,
    span_name: str,
    step_type: Union[StepType, str],
    service: Optional[Tracing],
    records_input: bool,
    on_result: Callable[[Tracing, Any, Any], None],
) -> Callable:
    """Wraps `func` (sync or async) in a step. Recording failures are logged and never reach the caller."""

    def begin(svc: Tracing, run_id: Any, args: tuple, kwargs: dict) -> None:
        if not records_input:
            return
        try:
            payload = _describe_call(func, args, kwargs) if svc.captures_content else None
            svc.annotate_run(run_id, step_input_attributes(step_type, span_name, svc.capture(payload)))
        except Exception:
            logger.warning("[MemTrace] Could not record trace input for %s", span_name)

    def finish(svc: Tracing, run_id: Any, value: Any) -> None:
        try:
            on_result(svc, run_id, value)
        except Exception:
            logger.warning("[MemTrace] Could not record trace result for %s", span_name)

    if inspect.iscoroutinefunction(func):

        @functools.wraps(func)
        async def async_wrapper(*args, **kwargs):
            svc = service or get_tracing()
            with svc.step(span_name, step_type) as run_id:
                begin(svc, run_id, args, kwargs)
                value = await func(*args, **kwargs)
                finish(svc, run_id, value)
                return value

        return async_wrapper

    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        svc = service or get_tracing()
        with svc.step(span_name, step_type) as run_id:
            begin(svc, run_id, args, kwargs)
            value = func(*args, **kwargs)
            finish(svc, run_id, value)
            return value

    return wrapper


def _record_result(
    svc: Tracing, run_id: Any, step_type: str, value: Any, extractor: Optional[Callable[[Any], Any]]
) -> None:
    """What `trace` records of a return value depends on the type of step."""
    if extractor is not None:
        semantic = extractor(value)
    else:
        semantic = {} if step_type == "guardrail" else value
    if step_type == "guardrail":
        _record_guardrail(svc, run_id, semantic)
    elif step_type == "retriever":
        _record_retrieval(svc, run_id, semantic)
    elif not step_type.startswith("guardrail."):
        svc.annotate_run(run_id, step_output_attributes(step_type, svc.capture(value)))


def _record_guardrail(svc: Tracing, run_id: Any, verdict: Any) -> None:
    if not isinstance(verdict, dict):
        raise ValueError("guardrail result extractor must return a mapping")
    blocked = verdict.get("blocked")
    if not isinstance(blocked, bool):
        return
    svc.annotate_run(run_id, {"guardrail.blocked": blocked})
    if blocked:
        reason = verdict.get("reason")
        attrs = {"guardrail.check": reason} if isinstance(reason, str) else {}
        with svc.step("guardrail.blocked", "guardrail.blocked", attrs):
            pass


def _record_retrieval(svc: Tracing, run_id: Any, returned: Any) -> None:
    raw = returned.get("documents") if isinstance(returned, dict) and "documents" in returned else returned
    docs = as_documents(raw)
    if docs is not None:
        svc.record_retrieved_chunks(docs)
    elif isinstance(raw, (list, tuple)):
        svc.annotate_run(run_id, {"memtrace.retriever.documents": len(raw)})


def _describe_call(func: Any, args: tuple, kwargs: dict) -> Any:
    try:
        bound = inspect.signature(func).bind_partial(*args, **kwargs)
        return {k: v for k, v in bound.arguments.items() if k not in ("self", "cls")}
    except Exception:
        return {"args": list(args), "kwargs": kwargs}
