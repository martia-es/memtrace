"""Judges for a free-text criterion and for relevance, answering yes/no or on a 1-5 scale."""

from typing import Any, Mapping, Optional

from memtrace.application.evaluation.llm_json import json_object
from memtrace.application.evaluators.judge import LLMJudgeEvaluator
from memtrace.domain.evaluation import Score
from memtrace.ports.outbound.evaluation import LLMClient

_BOOLEAN_PROMPT = (
    "You are a strict, impartial evaluator. Respond with a single JSON object and nothing else, of the shape "
    '{"score": true or false, "reasoning": "<one sentence>"}.'
)
_SCALE_PROMPT = (
    "You are a strict, impartial evaluator. Respond with a single JSON object and nothing else, of the shape "
    '{"score": <integer from 1 (not at all) to 5 (completely)>, "reasoning": "<one sentence>"}.'
)


class Criteria(LLMJudgeEvaluator):
    """Judges `output` against your own `criteria`, under the score name `name`.

    Boolean by default. With `scale=True` the judge answers 1 to 5, stored as 0 to 1 (`(n - 1) / 4`).
    """

    def __init__(
        self, *, name: str, criteria: str, client: LLMClient, model: Optional[str] = None, scale: bool = False
    ):
        if not name.strip() or not criteria.strip():
            raise ValueError("name and criteria must not be empty")
        super().__init__(client=client, model=model)
        self.name = name
        self._criteria = criteria
        self._scale = scale

    def system_prompt(self) -> str:
        return _SCALE_PROMPT if self._scale else _BOOLEAN_PROMPT

    def build_prompt(
        self, *, input: Any, output: Any, expected_output: Optional[Any], metadata: Optional[Mapping[str, Any]]
    ) -> str:
        expected = "" if expected_output is None else f"Expected answer:\n{expected_output}\n\n"
        question = "How well does the answer meet" if self._scale else "Does the answer meet"
        return (
            f"Criterion:\n{self._criteria}\n\n"
            f"Question:\n{input}\n\n"
            f"{expected}"
            f"Answer:\n{output}\n\n"
            f"{question} the criterion? Judge only the criterion."
        )

    def __call__(
        self,
        *,
        input: Any,
        output: Any,
        expected_output: Optional[Any] = None,
        metadata: Optional[Mapping[str, Any]] = None,
        trace_id: Optional[str] = None,
    ) -> Score:
        prompt = self.build_prompt(input=input, output=output, expected_output=expected_output, metadata=metadata)
        raw = self._ask(prompt)
        parsed = json_object(raw)
        value = parsed.get("score")
        reasoning = parsed.get("reasoning")
        if not self._scale:
            if not isinstance(value, bool):
                raise ValueError(f"LLM judge 'score' must be true or false: {raw!r}")
            return self._verdict(raw, value=value, data_type="boolean", comment=reasoning)
        if isinstance(value, bool) or value not in (1, 2, 3, 4, 5):
            raise ValueError(f"LLM judge 'score' must be an integer from 1 to 5: {raw!r}")
        comment = f"{int(value)}/5: {reasoning}" if reasoning else f"{int(value)}/5"
        return self._verdict(raw, value=(value - 1) / 4, data_type="numeric", comment=comment)


class Relevance(Criteria):
    """`relevance`, 0 to 1: does `output` answer what was asked, without going off topic?"""

    def __init__(self, *, client: LLMClient, model: Optional[str] = None):
        super().__init__(
            name="relevance",
            criteria="The answer addresses what the question asks, completely and without going off topic. "
            "Do not judge whether it is factually correct.",
            client=client,
            model=model,
            scale=True,
        )
