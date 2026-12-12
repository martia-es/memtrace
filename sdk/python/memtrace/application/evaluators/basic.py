"""Built-in evaluators: plain `Evaluator`s with no dependency on MemTrace."""

from typing import Any, Callable, Optional

from memtrace.domain.evaluation import Score


class _Comparison:
    """Scores `passes(output, expected_output)`; False, with a comment, when there is no expectation."""

    def __init__(self, name: str, passes: Callable[[Any, Any], bool]) -> None:
        self.name = name
        self._passes = passes

    def __call__(self, *, output: Any, expected_output: Optional[Any]) -> Score:
        if expected_output is None:
            return Score(name=self.name, value=False, data_type="boolean", comment="no expected_output to compare")
        return Score(name=self.name, value=self._passes(output, expected_output), data_type="boolean")


exact_match = _Comparison("exact_match", lambda output, expected: output == expected)
contains = _Comparison("contains", lambda output, expected: str(expected) in str(output))
