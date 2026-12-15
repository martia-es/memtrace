"""`run_experiment`: picks the dataset source and results sink for the data it is given."""

from pathlib import Path
from typing import Any, Iterable, Mapping, Optional, Sequence, Tuple, Union

from memtrace.adapters.outbound.files.local_dataset_source import LocalFileDatasetSource
from memtrace.application.evaluation.item_scope import item_scope
from memtrace.application.evaluation.runner import run_experiment as _execute_experiment
from memtrace.dependency_container import active_service
from memtrace.domain.evaluation import DEFAULT_RUN_KIND, EvalItem, ExperimentResult, RepeatedExperimentResult
from memtrace.ports.outbound.evaluation import DatasetSource, Evaluator, ResultsSink, TaskFunction

_AUTO = object()


def run_experiment(
    *,
    data: Union[str, Path, DatasetSource, Iterable[Union[Mapping[str, Any], EvalItem]]],
    task: TaskFunction,
    evaluators: Sequence[Evaluator],
    name: str,
    dataset_version: Optional[str] = None,
    sink: Any = _AUTO,
    max_workers: int = 4,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    repeats: int = 1,
    kind: str = DEFAULT_RUN_KIND,
) -> Union[ExperimentResult, RepeatedExperimentResult]:
    """Runs `task` against every item of `data` and scores each output with `evaluators`.

    `repeats` (1-10, default 1): run the whole experiment that many times in this one call, under identical
    conditions, to measure how much the result moves when nothing changes (the noise of the evaluation,
    ADR-097). With the default you get an `ExperimentResult` as always; with `repeats=3` a
    `RepeatedExperimentResult` (`.executions`, and `.summary()` with each evaluator's mean and noise). Each
    execution is uploaded as its own run and the dashboard groups them. Costs `repeats` times the time and tokens.

    `kind` (default `"quality"`): the kind of run, shown as a badge in the dashboard and used to filter runs (ADR-103).
    `"redteam"` marks an attack run (`memtrace.redteam` sets it for you); any other value raises `ValueError`.

    `data`: a dataset id (`str`, fetched from MemTrace's query API), a `pathlib.Path` to a local
    `.json`/`.jsonl` file, a `DatasetSource`, or a plain iterable of
    `{"input", "expected_output"?, "metadata"?}` dicts / `EvalItem`s — no MemTrace dependency
    except in the dataset-id case.

    `dataset_version`: "major.minor" (e.g. `"2.1"`) of the MemTrace dataset to read; only valid
    when `data` is a dataset id. Omitted, the latest version is used.

    `sink`: where results go. Left at its default, results upload automatically only when
    `data` was a dataset id (to that same dataset's runs) — MemTrace never guesses a
    destination for data it didn't hand you. Pass your own `ResultsSink` (or `IncrementalResultsSink`,
    which receives items as they finish) to upload elsewhere, or `sink=None` to keep the result only
    in memory. If saving fails after the items ran, `ResultsUploadError.result` still holds everything.

    If `init_tracer()` was called before, each item runs inside its own trace (`eval.item` span) and its
    id is stored with the result: the dashboard reads latency, tokens and cost of every item from it.
    Without a tracer those columns stay empty.
    """
    if dataset_version is not None and not isinstance(data, str):
        raise ValueError("dataset_version only applies when `data` is a MemTrace dataset id")
    source, default_sink = _resolve_data(data, dataset_version, base_url, api_key, upload=sink is _AUTO)
    return _execute_experiment(
        data=source,
        task=task,
        evaluators=evaluators,
        name=name,
        sink=default_sink if sink is _AUTO else sink,
        max_workers=max_workers,
        item_scope=item_scope(active_service()),
        repeats=repeats,
        kind=kind,
    )


def _resolve_data(
    data: Any, version: Optional[str], base_url: Optional[str], api_key: Optional[str], *, upload: bool
) -> Tuple[Any, Optional[ResultsSink]]:
    """`(source, default sink)`: only a MemTrace dataset id has a destination for its results."""
    if isinstance(data, Path):
        return LocalFileDatasetSource(data), None
    if not isinstance(data, str):
        return data, None
    from memtrace.adapters.outbound.http.evaluation_api import MemTraceDatasetSource, MemTraceResultsSink

    source = MemTraceDatasetSource(data, version=version, base_url=base_url, api_key=api_key)
    sink = MemTraceResultsSink(data, version=version, base_url=base_url, api_key=api_key) if upload else None
    return source, sink
