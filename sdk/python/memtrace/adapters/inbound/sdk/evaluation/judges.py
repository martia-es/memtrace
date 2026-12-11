"""Public entry point for LLM-as-judge evaluators (see ADR-029).

Same facade pattern as `memtrace.evaluation`: plug in any `LLMClient` — `memtrace.adapters.outbound.
llm.anthropic_client.AnthropicJudgeClient` is a default, optional one, but a judge written
against the `LLMClient` protocol works with any vendor. Both judges are plain `Evaluator`s,
so they drop straight into `run_experiment(evaluators=[...])` alongside `exact_match`, etc.

    from memtrace.adapters.inbound.sdk.evaluation import run_experiment
    from memtrace.adapters.inbound.sdk.evaluation.judges import Correctness
    from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient

    correctness = Correctness(client=AnthropicJudgeClient())
    result = run_experiment(data=[...], task=my_agent, evaluators=[correctness], name="v2")

Requires the `eval` extra for the bundled Anthropic client: `pip install
"memtrace-ai[eval]"` — not needed if you bring your own `LLMClient`.
"""

from memtrace.application.judges import Correctness, Faithfulness, LLMJudgeEvaluator
from memtrace.ports.outbound.evaluation import LLMClient, LLMReply

__all__ = ["LLMClient", "LLMReply", "LLMJudgeEvaluator", "Correctness", "Faithfulness"]
