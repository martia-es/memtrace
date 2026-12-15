import uuid
from contextlib import contextmanager
from typing import Any, Iterable, List, Mapping, Optional

from memtrace.domain.evaluation import EvalItem, ExperimentResult
from memtrace.ports.outbound.evaluation import DatasetSource, IncrementalResultsSink, ResultsSink
from memtrace.ports.outbound.redaction import PiiRedactor
from memtrace.ports.outbound.tracing import SpanHandle, SpanPort


class FakeHandle(SpanHandle):
    def __init__(self, name, attributes, parent):
        self.name, self.parent = name, parent
        self.attributes = dict(attributes)
        self.ended = False
        self._trace_id = parent.trace_id if parent is not None else uuid.uuid4().hex
        self.error: Optional[BaseException] = None

    @property
    def trace_id(self) -> str:
        return self._trace_id

    def set_attributes(self, attributes: Mapping[str, Any]) -> None:
        self.attributes.update(attributes)

    def end(self, error=None) -> None:
        self.ended, self.error = True, error


class FakeSpanPort(SpanPort):
    """In-memory outbound port: lets the application be tested without OpenTelemetry."""

    def __init__(self):
        self.spans: List[FakeHandle] = []
        self._current: Optional[FakeHandle] = None
        self.fail = False

    def start_span(self, name, attributes, parent=None):
        if self.fail:
            raise RuntimeError("backend down")
        span = FakeHandle(name, attributes, parent or self._current)
        self.spans.append(span)
        return span

    @contextmanager
    def activate(self, span):
        previous, self._current = self._current, span
        try:
            yield
        finally:
            self._current = previous

    @property
    def tracer_provider(self):
        return None

    def current(self):
        return self._current

    def flush(self, timeout_millis=30000):
        return True

    def shutdown(self):
        pass


class FakeDatasetSource(DatasetSource):
    """In-memory `DatasetSource`: lets `run_experiment` be tested without a real backend."""

    def __init__(self, items: Iterable[EvalItem]):
        self._items = list(items)
        self.fetch_calls = 0

    def fetch(self) -> Iterable[EvalItem]:
        self.fetch_calls += 1
        return list(self._items)


class FakeResultsSink(ResultsSink):
    """In-memory `ResultsSink`: records every `ExperimentResult` it receives."""

    def __init__(self):
        self.saved: List[ExperimentResult] = []

    def save(self, result: ExperimentResult) -> None:
        self.saved.append(result)


class FakeIncrementalSink(IncrementalResultsSink):
    """Records the lifecycle an `IncrementalResultsSink` sees; can fail `add`/`finish` on demand."""

    def __init__(self, fail_add=False, fail_finish=False, fail_start=False):
        self.events: List[str] = []
        self.started_with = None
        self.added: List[Any] = []
        self.finished: Optional[ExperimentResult] = None
        self._fail = {"add": fail_add, "finish": fail_finish, "start": fail_start}

    def start(self, *, name, dataset_version, repeat=None, kind="quality"):
        self.kinds_seen = getattr(self, "kinds_seen", []) + [kind]
        if self._fail["start"]:
            raise RuntimeError("api down")
        self.events.append("start")
        self.started_with = (name, dataset_version)
        self.repeats_seen = getattr(self, "repeats_seen", []) + [repeat]

    def add(self, index, item_result):
        self.events.append("add")
        if self._fail["add"]:
            raise RuntimeError("add failed")
        self.added.append((index, item_result))

    def finish(self, result):
        self.events.append("finish")
        if self._fail["finish"]:
            raise RuntimeError("finish failed")
        self.finished = result


class OnlyThisRedactor(PiiRedactor):
    """Replaces any content with a fixed value, to prove the hook reaches every span."""

    def redact(self, value: Any) -> Any:
        return {"only": "this"}
