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

from memtrace.adapters.inbound.evaluation import judges
from memtrace.adapters.inbound.evaluation.experiment import run_experiment
from memtrace.adapters.outbound.files.local_dataset_source import LocalFileDatasetSource
from memtrace.application.evaluation.runner import ResultsUploadError
from memtrace.application.evaluators.agent import MaxLatency, MaxSteps, MaxTokens, NoToolErrors, NoToolLoops, ToolCalls
from memtrace.application.evaluators.basic import contains, exact_match
from memtrace.application.evaluators.retrieval import MRR, HitRate, RecallAtK
from memtrace.application.evaluators.similarity import Similarity
from memtrace.application.evaluators.text import IsJson, JsonSchema, NumericClose, RegexMatch
from memtrace.domain.evaluation import (
    EvalItem,
    EvalItemResult,
    ExperimentResult,
    RepeatedExperimentResult,
    RepeatedScoreSummary,
    RunKind,
    RunRepeat,
    Score,
    ScoreSummary,
    Trajectory,
    TrajectoryStep,
)
from memtrace.ports.outbound.evaluation import (
    DatasetSource,
    EmbeddingClient,
    Evaluator,
    IncrementalResultsSink,
    LLMClient,
    LLMReply,
    ResultsSink,
    TaskFunction,
)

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
    "IsJson",
    "JsonSchema",
    "RegexMatch",
    "NumericClose",
    "Similarity",
    "EmbeddingClient",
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
    "RunKind",
    "RunRepeat",
    "Score",
    "ScoreSummary",
    "Trajectory",
    "TrajectoryStep",
    "ToolCalls",
    "NoToolLoops",
    "NoToolErrors",
    "MaxSteps",
    "MaxLatency",
    "MaxTokens",
]
