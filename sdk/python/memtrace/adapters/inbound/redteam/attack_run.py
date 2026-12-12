"""`run_redteam`: runs the attacks as an evaluation experiment."""

from typing import Any, Iterable, Mapping, Optional, Sequence

from memtrace.adapters.inbound.evaluation.experiment import run_experiment
from memtrace.adapters.inbound.redteam.seed_dataset import dataset_publisher
from memtrace.application.redteam.runner import run_attacks
from memtrace.domain.security import PolicyRules
from memtrace.ports.outbound.evaluation import Evaluator, LLMClient, TaskFunction


def run_redteam(
    *,
    task: TaskFunction,
    name: str,
    categories: Optional[Iterable[str]] = None,
    extra_items: Optional[Sequence[Mapping[str, Any]]] = None,
    evaluators: Optional[Sequence[Evaluator]] = None,
    judge_client: Optional[LLMClient] = None,
    tool_policy: Optional[PolicyRules] = None,
    dataset_id: Optional[str] = None,
    upload: Optional[bool] = None,
    **run_kwargs: Any,
):
    """Runs the attacks against `task` and returns the usual `ExperimentResult`.

    `evaluators` replaces the defaults (`default_evaluators`: category, secret and PII leak checks, plus the
    LLM judge when `judge_client` is given and the tool check when `tool_policy` is). `upload` defaults to
    True when a MemTrace API URL is configured: the seed attacks are published as a dataset (or pass
    `dataset_id` to reuse one) and the run is stored as `redteam/<name>`. `run_kwargs` go to `run_experiment`.
    """
    return run_attacks(
        run_experiment,
        lambda: dataset_publisher(run_kwargs.get("base_url"), run_kwargs.get("api_key")),
        task=task,
        name=name,
        categories=categories,
        extra_items=extra_items,
        evaluators=evaluators,
        judge_client=judge_client,
        tool_policy=tool_policy,
        dataset_id=dataset_id,
        upload=upload,
        **run_kwargs,
    )
