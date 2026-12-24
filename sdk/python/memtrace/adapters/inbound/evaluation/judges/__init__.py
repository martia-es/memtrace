"""Public entry point for LLM-as-judge evaluators (see ADR-029).

Plug in any `LLMClient` — `memtrace.adapters.outbound.
llm.anthropic_client.AnthropicJudgeClient` is a default, optional one, but a judge written
against the `LLMClient` interface works with any vendor. Both judges are plain `Evaluator`s,
so they drop straight into `run_experiment(evaluators=[...])` alongside `exact_match`, etc.

    from memtrace import evaluation
    from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient

    correctness = evaluation.judges.Correctness(client=AnthropicJudgeClient())
    result = evaluation.run_experiment(data=[...], task=my_agent, evaluators=[correctness], name="v2")

Requires the `eval` extra for the bundled Anthropic client: `pip install
"memtrace-ai[eval]"` — not needed if you bring your own `LLMClient`.
"""

from memtrace.application.evaluators.context_precision import ContextPrecision
from memtrace.application.evaluators.correctness import Correctness
from memtrace.application.evaluators.criteria import Criteria, Relevance
from memtrace.application.evaluators.faithfulness import Faithfulness
from memtrace.application.evaluators.judge import LLMJudgeEvaluator
from memtrace.ports.outbound.evaluation import LLMClient, LLMReply

__all__ = ["LLMClient", "LLMReply", "LLMJudgeEvaluator", "Correctness", "Faithfulness", "Criteria", "Relevance", "ContextPrecision"]
