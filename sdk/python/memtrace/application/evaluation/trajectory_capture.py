"""Per-item capture of what the agent did (tool and LLM calls), so agent evaluators can score it (ADR-028).

The runner opens a `trajectory_scope()` around each `task` call. The tracing backend reports every span through
`span_started` / `span_finished`; a span belongs to the scope it was opened in, or to the one of its parent span, so items
running in parallel never mix and spans opened from the agent's own threads are kept.
"""

import json
import threading
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any, Dict, Iterator, List, Mapping, Optional, Tuple

from memtrace.application.tracing.span_normalization import active_span_normalizers, fill_missing
from memtrace.domain import semconv as sc
from memtrace.domain.attributes import infer_step_type
from memtrace.domain.evaluation import TrajectoryStep

_LLM_OPERATIONS = ("chat", "text_completion", "generate_content")


class _Bucket:
    def __init__(self) -> None:
        self.traced = False
        self.spans: List[Any] = []
        self.steps: List[Tuple[int, TrajectoryStep]] = []

    def result(self) -> Optional[Tuple[TrajectoryStep, ...]]:
        """The steps in the order they started, or None when nothing was traced."""
        return tuple(step for _, step in sorted(self.steps, key=lambda s: s[0])) if self.traced else None


_current: ContextVar[Optional[_Bucket]] = ContextVar("memtrace_item_trajectory", default=None)
_lock = threading.Lock()
_members: Dict[Any, _Bucket] = {}


@contextmanager
def trajectory_scope() -> Iterator[_Bucket]:
    bucket = _Bucket()
    token = _current.set(bucket)
    try:
        yield bucket
    finally:
        _current.reset(token)
        with _lock:
            for key in bucket.spans:  # spans that never ended
                _members.pop(key, None)


def span_started(span_id: Any, parent_id: Any) -> None:
    if not _members and _current.get() is None:
        return  # no experiment running: stay out of the way
    with _lock:
        bucket = _members.get(parent_id) or _current.get()
        if bucket is not None:
            bucket.traced = True
            bucket.spans.append(span_id)
            _members[span_id] = bucket


def span_finished(span_id: Any, attributes: Mapping[str, Any], *, start: int, failed: bool) -> None:
    if not _members:
        return
    with _lock:
        bucket = _members.pop(span_id, None)
    if bucket is None:
        return
    step = _step(attributes, failed)
    if step is not None:
        with _lock:
            bucket.steps.append((start, step))


def _arguments(raw: Any) -> Any:
    value = raw
    for _ in range(2):  # the captured text is JSON, sometimes of a string that is JSON itself
        if not isinstance(value, str):
            break
        try:
            value = json.loads(value)
        except ValueError:
            break
    # LangChain's auto-instrumentation wraps the arguments with the callback's own data
    if isinstance(value, dict) and "input_str" in value and isinstance(value.get("inputs"), dict):
        return value["inputs"]
    return value


def _step(attributes: Mapping[str, Any], failed: bool) -> Optional[TrajectoryStep]:
    attrs = dict(attributes)
    for normalizer in active_span_normalizers():
        attrs.update(fill_missing(attrs, normalizer.normalize(attrs)))
    operation = attrs.get(sc.GEN_AI_OPERATION_NAME)
    kind = attrs.get(sc.MEMTRACE_STEP_TYPE) or infer_step_type(attrs)
    if operation in _LLM_OPERATIONS or kind == "llm":
        total = attrs.get(sc.GEN_AI_USAGE_TOTAL_TOKENS)
        if total is None:
            used = [attrs.get(k) for k in (sc.GEN_AI_USAGE_INPUT_TOKENS, sc.GEN_AI_USAGE_OUTPUT_TOKENS)]
            total = sum(u for u in used if u is not None) if any(u is not None for u in used) else None
        return TrajectoryStep(
            kind="llm", name=str(attrs.get(sc.GEN_AI_REQUEST_MODEL) or ""), failed=failed, tokens=total
        )
    name = attrs.get(sc.GEN_AI_TOOL_NAME)
    if name and (kind == "tool" or operation == "execute_tool"):
        return TrajectoryStep(
            kind="tool",
            name=str(name),
            arguments=_arguments(attrs.get(sc.GEN_AI_TOOL_CALL_ARGUMENTS)),
            failed=failed,
        )
    return None
