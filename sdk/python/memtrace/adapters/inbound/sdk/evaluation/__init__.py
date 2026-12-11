"""Offline evaluation: run your agent against a dataset and score its output.

Runs entirely in your own process (script, notebook, CI job) — MemTrace hosts nothing for
this (see ADR-027, roadmap Fase 1.75). `Evaluator` and the dataset items are plain values,
so nothing here requires MemTrace's API:

    from memtrace import evaluation

    def my_agent(*, item):
        return call_my_agent(item.input)

    result = evaluation.run_experiment(
        data=[{"input": "2+2?", "expected_output": "4"}],
        task=my_agent,
        evaluators=[evaluation.exact_match],
        name="smoke-test",
        sink=None,  # keep the result in memory; don't touch MemTrace at all
    )
    print(result.dataset_version, result.summary())  # per-evaluator pass rate / average, computed locally

Other ways to give it data:
  - `data=Path("examples.jsonl")` (or `.json`): a local file, one `{"input", "expected_output"?,
    "metadata"?}` row per line / list element. No MemTrace involved.
  - `data="<dataset_id>"`: pull items from MemTrace's query API (needs the `eval` extra:
    `pip install 'memtrace-ai[eval]'`), latest version by default; add `dataset_version="2.1"` to
    pin one exact version. Results are uploaded back to that same dataset while the experiment runs,
    recorded against the exact version that was read, unless you pass your own `sink`.
"""

from memtrace.adapters.inbound.sdk.evaluation import judges
from memtrace.adapters.inbound.sdk.evaluation.api import (
    MRR,
    DatasetSource,
    EvalItem,
    EvalItemResult,
    Evaluator,
    ExperimentResult,
    HitRate,
    IncrementalResultsSink,
    LocalFileDatasetSource,
    RecallAtK,
    RepeatedExperimentResult,
    RepeatedScoreSummary,
    ResultsSink,
    ResultsUploadError,
    RunRepeat,
    Score,
    ScoreSummary,
    TaskFunction,
    contains,
    exact_match,
    run_experiment,
)
from memtrace.adapters.inbound.sdk.evaluation.judges import LLMClient, LLMReply

__all__ = [
    "LLMClient",
    "LLMReply",
    "judges",
    "run_experiment",
    "exact_match",
    "contains",
    "RecallAtK",
    "MRR",
    "HitRate",
    "DatasetSource",
    "LocalFileDatasetSource",
    "Evaluator",
    "IncrementalResultsSink",
    "ResultsSink",
    "ResultsUploadError",
    "TaskFunction",
    "EvalItem",
    "EvalItemResult",
    "ExperimentResult",
    "RepeatedExperimentResult",
    "RepeatedScoreSummary",
    "RunRepeat",
    "Score",
    "ScoreSummary",
]
