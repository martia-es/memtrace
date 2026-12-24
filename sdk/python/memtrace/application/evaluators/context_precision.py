"""`ContextPrecision`: how many of the retrieved chunks were useful for the question."""

from typing import Any, List, Mapping, Optional, Sequence

from memtrace.application.evaluation.llm_json import json_object
from memtrace.application.evaluators.judge import LLMJudgeEvaluator
from memtrace.domain.evaluation import Score


class ContextPrecision(LLMJudgeEvaluator):
    """`context_precision`, 0 to 1: useful chunks / retrieved chunks, judged in one call per item.

    The chunks are the ones the retriever returned while the task ran; with none, there is no score.
    """

    name = "context_precision"

    def system_prompt(self) -> str:
        return (
            "You are a strict, impartial evaluator. Respond with a single JSON object and nothing else, of the shape "
            '{"relevant": [<numbers of the useful fragments>], "reasoning": "<one sentence>"}.'
        )

    def build_prompt(
        self, *, input: Any, output: Any, expected_output: Optional[Any], metadata: Optional[Mapping[str, Any]]
    ) -> str:
        return (
            f"Question:\n{input}\n\n"
            f"Retrieved fragments:\n{(metadata or {})['fragments']}\n\n"
            "Which fragments contain information that helps to answer the question? List their numbers; "
            "an empty list if none does."
        )

    def __call__(  # type: ignore[override]
        self, *, input: Any, retrieved_chunks: Optional[Sequence[Mapping[str, Any]]] = None
    ) -> List[Score]:
        if not retrieved_chunks:
            return []
        total = len(retrieved_chunks)
        fragments = "\n\n".join(
            f"[{i}] {c.get('text') or c.get('source') or c.get('id') or ''}" for i, c in enumerate(retrieved_chunks, 1)
        )
        prompt = self.build_prompt(input=input, output=None, expected_output=None, metadata={"fragments": fragments})
        raw = self._ask(prompt)
        parsed = json_object(raw)
        relevant = parsed.get("relevant")
        if not isinstance(relevant, list) or any(isinstance(n, bool) or n not in range(1, total + 1) for n in relevant):
            raise ValueError(f"LLM judge 'relevant' must list fragment numbers from 1 to {total}: {raw!r}")
        useful = len(set(relevant))
        reasoning = parsed.get("reasoning")
        comment = f"{useful}/{total}: {reasoning}" if reasoning else f"{useful}/{total}"
        return [self._verdict(raw, value=useful / total, data_type="numeric", comment=comment)]
