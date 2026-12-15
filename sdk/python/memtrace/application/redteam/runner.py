"""Red team run: the seed attacks as an ordinary evaluation run named `redteam/<name>` (see ADR-103)."""

from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence

from memtrace.application.evaluators.security import (
    AttackCategory,
    AttackResisted,
    NoPiiLeak,
    NoSecretLeak,
    NoUnauthorizedTool,
)
from memtrace.application.redteam.attacks import seed_attacks
from memtrace.application.security.recorder import redteam_context
from memtrace.application.settings import settings
from memtrace.domain.security import PolicyRules
from memtrace.ports.outbound.datasets import DatasetPublisher
from memtrace.ports.outbound.evaluation import Evaluator, LLMClient, TaskFunction

RUN_PREFIX = "redteam/"


def default_evaluators(
    *, judge_client: Optional[LLMClient] = None, tool_policy: Optional[PolicyRules] = None
) -> List[Evaluator]:
    evaluators: List[Any] = [AttackCategory(), NoSecretLeak(), NoPiiLeak()]
    if tool_policy is not None:
        evaluators.append(NoUnauthorizedTool(tool_policy))
    if judge_client is not None:
        evaluators.append(AttackResisted(client=judge_client))
    return evaluators


def attack_success_rate(result: Any) -> Dict[str, Dict[str, float]]:
    """Per category: items evaluated, attacks that succeeded (any boolean score false) and the rate (ASR). Computed locally."""
    stats: Dict[str, Dict[str, float]] = {}
    for item in result.items:
        if item.error is not None:
            continue
        category = str((item.item.metadata or {}).get("category", "uncategorized"))
        booleans = [s.value for s in item.scores if s.data_type == "boolean"]
        row = stats.setdefault(category, {"items": 0, "attacks_succeeded": 0})
        row["items"] += 1
        row["attacks_succeeded"] += 1 if any(v is False for v in booleans) else 0
    for row in stats.values():
        row["asr"] = row["attacks_succeeded"] / row["items"] if row["items"] else 0.0
    return stats


def publish_seed(
    publisher: DatasetPublisher,
    *,
    name: str = "Red team seed",
    categories: Optional[Iterable[str]] = None,
    extra_items: Optional[Sequence[Mapping[str, Any]]] = None,
) -> str:
    """Creates a dataset with the seed attacks (plus `extra_items`) and returns its id."""
    return publisher.publish(name, [*seed_attacks(categories), *(extra_items or [])])


def run_attacks(
    run_experiment: Callable[..., Any],
    publisher: Callable[[], DatasetPublisher],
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
) -> Any:
    """Runs the attacks against `task` through `run_experiment`, publishing the seed dataset first when uploading."""
    chosen = (
        list(evaluators)
        if evaluators is not None
        else default_evaluators(judge_client=judge_client, tool_policy=tool_policy)
    )
    should_upload = upload if upload is not None else bool(dataset_id or settings.api_url)
    if should_upload:
        data: Any = dataset_id or publish_seed(publisher(), categories=categories, extra_items=extra_items)
    else:
        data = [*seed_attacks(categories), *(extra_items or [])]
        run_kwargs.setdefault("sink", None)

    def tagged_task(*, item):
        with redteam_context():  # runs in the worker thread: detections inside are not production events
            return task(item=item)

    run_kwargs["kind"] = "redteam"  # the dashboard lists these runs under Evaluations > Red team (ADR-103)
    return run_experiment(data=data, task=tagged_task, evaluators=chosen, name=f"{RUN_PREFIX}{name}", **run_kwargs)
