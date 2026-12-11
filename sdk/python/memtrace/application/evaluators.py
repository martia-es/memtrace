"""Built-in evaluators: plain `Evaluator`s with no dependency on MemTrace."""

from typing import Any, Optional

from memtrace.domain.evaluation import Score


class _ExactMatch:
    """Scores True if `output == expected_output` (skipped if there's no expectation)."""

    name = "exact_match"

    def __call__(self, *, output: Any, expected_output: Optional[Any]) -> Score:
        if expected_output is None:
            return Score(name=self.name, value=False, data_type="boolean", comment="no expected_output to compare")
        return Score(name=self.name, value=output == expected_output, data_type="boolean")


class _Contains:
    """Scores True if the (stringified) expected output appears in the (stringified) output."""

    name = "contains"

    def __call__(self, *, output: Any, expected_output: Optional[Any]) -> Score:
        if expected_output is None:
            return Score(name=self.name, value=False, data_type="boolean", comment="no expected_output to compare")
        return Score(name=self.name, value=str(expected_output) in str(output), data_type="boolean")


exact_match = _ExactMatch()
contains = _Contains()
