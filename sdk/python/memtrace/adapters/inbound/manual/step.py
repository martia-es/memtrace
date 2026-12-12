import functools
import inspect
import logging
from collections.abc import Mapping
from contextlib import AbstractContextManager, contextmanager, nullcontext
from dataclasses import dataclass
from typing import Any, Callable, Dict, Iterator, Optional, Sequence, Union

from memtrace.application.tracing.context import session, user
from memtrace.domain.attributes import step_input_attributes, step_output_attributes
from memtrace.domain.model import StepType
from memtrace.ports.inbound.tracing import Tracing, get_tracing

logger = logging.getLogger("memtrace")
_document_adapters: Dict[type, Callable[[Any], Any]] = {}


def register_document_adapter(document_type: type, adapter: Callable[[Any], Any]) -> None:
    """Register a converter for a custom document type, returning a supported document mapping."""
    _document_adapters[document_type] = adapter


def _documents(value: Any) -> Optional[list]:
    # Never consume generators or reinterpret an arbitrary object as a collection of documents.
    if not isinstance(value, (list, tuple)):
        return None
    docs = []
    for item in value:
        adapter = next((fn for cls, fn in _document_adapters.items() if isinstance(item, cls)), None)
        if adapter is not None:
            item = adapter(item)
        if isinstance(item, Mapping) and not any(key in item for key in ("text", "content", "page_content")):
            return None
        if not (isinstance(item, (str, Mapping)) or hasattr(item, "page_content")):
            return None
        docs.append(item)
    return docs


def trace(
    _func=None,
    *,
    type: str = "chain",
    name: Optional[str] = None,
    result: Optional[Callable[[Any], Any]] = None,
    service: Optional[Tracing] = None,
    _legacy: bool = False,
):
    """Trace a function. Retriever returns are recorded automatically; guardrail results can be interpreted with `result`.

    The extractor and document adapters affect observability only: their errors never alter the function's return value.
    Guardrail inputs and outputs are never captured automatically.
    """

    def decorate(func):
        span_name = name or func.__name__

        def finish(svc, run_id, value):
            try:
                if _legacy:
                    svc.annotate_run(run_id, step_output_attributes(type, svc.capture(value)))
                    return
                semantic = result(value) if result is not None else ({} if type == "guardrail" else value)
                if type == "guardrail":
                    if not isinstance(semantic, dict):
                        raise ValueError("guardrail result extractor must return a mapping")
                    blocked = semantic.get("blocked")
                    if isinstance(blocked, bool):
                        svc.annotate_run(run_id, {"guardrail.blocked": blocked})
                        if blocked:
                            reason = semantic.get("reason")
                            attrs = {"guardrail.check": reason} if isinstance(reason, str) else {}
                            with svc.step("guardrail.blocked", "guardrail.blocked", attrs):
                                pass
                elif type.startswith("guardrail."):
                    pass
                elif type == "retriever":
                    raw = (
                        semantic.get("documents")
                        if isinstance(semantic, dict) and "documents" in semantic
                        else semantic
                    )
                    docs = _documents(raw)
                    if docs is not None:
                        svc.record_retrieved_chunks(docs)
                    elif isinstance(raw, (list, tuple)):
                        svc.annotate_run(run_id, {"memtrace.retriever.documents": len(raw)})
                else:
                    svc.annotate_run(run_id, step_output_attributes(type, svc.capture(value)))
            except Exception:
                logger.warning("[MemTrace] Could not record trace result for %s", span_name)

        def begin(svc, run_id, args, kwargs):
            if _legacy or not (type == "guardrail" or type.startswith("guardrail.")):
                try:
                    payload = _describe_call(func, args, kwargs) if svc.captures_content else None
                    svc.annotate_run(run_id, step_input_attributes(type, span_name, svc.capture(payload)))
                except Exception:
                    logger.warning("[MemTrace] Could not record trace input for %s", span_name)

        if inspect.iscoroutinefunction(func):

            @functools.wraps(func)
            async def async_wrapper(*args, **kwargs):
                svc = service or get_tracing()
                with svc.step(span_name, type) as run_id:
                    begin(svc, run_id, args, kwargs)
                    value = await func(*args, **kwargs)
                    finish(svc, run_id, value)
                    return value

            return async_wrapper

        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            svc = service or get_tracing()
            with svc.step(span_name, type) as run_id:
                begin(svc, run_id, args, kwargs)
                value = func(*args, **kwargs)
                finish(svc, run_id, value)
                return value

        return wrapper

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


def _describe_call(func: Any, args: tuple, kwargs: dict) -> Any:
    try:
        bound = inspect.signature(func).bind_partial(*args, **kwargs)
        return {k: v for k, v in bound.arguments.items() if k not in ("self", "cls")}
    except Exception:
        return {"args": list(args), "kwargs": kwargs}


def trace_step(
    name: Optional[str] = None,
    step_type: Union[StepType, str] = StepType.CHAIN,
    *,
    service: Optional[Tracing] = None,
):
    """Decorator for sync or async functions and methods of agents and tools.

    With MEMTRACE_CAPTURE_CONTENT=true it also records the arguments and the return value.
    `service` selects an explicit tracer; by default the global one is used.
    """

    return trace(type=step_type, name=name, service=service, _legacy=True)


@dataclass(frozen=True)
class Turn:
    trace_id: Optional[str]


@contextmanager
def turn(
    session_id: str,
    *,
    user_id: Optional[str] = None,
    name: str = "conversation_turn",
    service: Optional[Tracing] = None,
) -> Iterator[Turn]:
    """Trace a turn in a conversation. Its ID is None if a span could not be opened."""
    svc = service or get_tracing()
    with session(session_id), user(user_id) if user_id is not None else nullcontext():
        with svc.step(name, "chain") as run_id:
            yield Turn(trace_id=svc.current_trace_id() if run_id is not None else None)


def record_retrieved_chunks(documents: Sequence[Any], *, service: Optional[Tracing] = None) -> None:
    """Records the chunks a retrieval step returned on the current span (use inside a `retriever` step). Never raises.

    `documents`: strings, dicts (`text`, `id`?, `source`?, `score`?) or LangChain-like documents
    (`page_content` + `metadata`). The list order is the rank. The chunk text is exported only when
    content capture is enabled; the count is always recorded.
    """
    (service or get_tracing()).record_retrieved_chunks(documents)
