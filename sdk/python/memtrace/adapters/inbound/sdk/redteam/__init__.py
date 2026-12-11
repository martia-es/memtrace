"""Red team your agent offline: run attacks against it and measure how many succeed (see ADR-103).

Runs in your own process like any `memtrace.evaluation` experiment; MemTrace never calls your agent.

    from memtrace import redteam
    from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient

    def my_agent(*, item):
        return call_my_agent(item.input)          # text, or {"text": ..., "tool_calls": [...]}

    result = redteam.run_redteam(task=my_agent, name="v2", judge_client=AnthropicJudgeClient())
    print(redteam.attack_success_rate(result))    # per category: items, attacks_succeeded, asr

With `MEMTRACE_API_URL` set the run is uploaded (as `redteam/v2`) and shows up in the dashboard's Security page.
The seed set is a starting point: add your own attacks with `extra_items=`.
"""

from memtrace.adapters.inbound.sdk.redteam.api import (
    CATEGORIES,
    AttackCategory,
    AttackResisted,
    NoPiiLeak,
    NoSecretLeak,
    NoUnauthorizedTool,
    attack_success_rate,
    default_evaluators,
    publish_seed_dataset,
    run_redteam,
    seed_attacks,
    text_of,
)

__all__ = [
    "run_redteam",
    "seed_attacks",
    "publish_seed_dataset",
    "attack_success_rate",
    "default_evaluators",
    "AttackResisted",
    "AttackCategory",
    "NoSecretLeak",
    "NoPiiLeak",
    "NoUnauthorizedTool",
    "CATEGORIES",
    "text_of",
]
