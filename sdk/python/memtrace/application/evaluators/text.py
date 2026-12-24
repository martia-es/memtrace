"""Built-in evaluators that need no judge: JSON, JSON Schema, regular expression and numbers."""

import json
import math
import re
from typing import Any, List, Mapping, Optional, Pattern, Union

from memtrace.domain.evaluation import Score

# The same notation in both SDKs: `float()` alone would also accept "inf", "nan" or "1_000".
_NUMBER = re.compile(r"\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*", re.ASCII)
# Absorbs binary rounding, so that 1.01 is within 0.01 of 1.0.
_ROUNDING = 1e-9


def as_text(value: Any) -> str:
    """`value` as text: strings as they are, anything else as compact JSON."""
    if isinstance(value, str):
        return value
    if value is None:
        return ""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str)


def _reject(constant: str) -> Any:
    raise ValueError(f"{constant} is not valid JSON")


def _as_json(output: Any) -> Any:
    """The JSON value of `output`; raises `ValueError` when it has none."""
    if isinstance(output, (Mapping, list)):
        return output
    if not isinstance(output, str):
        raise ValueError("output is not JSON text, an object or an array")
    return json.loads(output, parse_constant=_reject)


def _boolean(name: str, value: bool, comment: Optional[str] = None) -> Score:
    return Score(name=name, value=value, data_type="boolean", comment=comment)


class IsJson:
    """`is_json`: the output is valid JSON as a whole (an object or array returned by the task counts)."""

    name = "is_json"

    def __call__(self, *, output: Any) -> Score:
        try:
            _as_json(output)
        except ValueError as exc:
            return _boolean(self.name, False, str(exc))
        return _boolean(self.name, True)


class JsonSchema:
    """`json_schema`: the output is JSON that satisfies `schema`. Needs the `jsonschema` package."""

    name = "json_schema"

    def __init__(self, schema: Mapping[str, Any]):
        try:
            from jsonschema.validators import validator_for
        except ImportError as exc:
            raise ImportError("JsonSchema requires: pip install 'memtrace-ai[eval]'") from exc
        validator = validator_for(schema)
        validator.check_schema(schema)
        self._validator = validator(schema)

    def __call__(self, *, output: Any) -> Score:
        try:
            value = _as_json(output)
        except ValueError as exc:
            return _boolean(self.name, False, str(exc))
        error = next(iter(self._validator.iter_errors(value)), None)
        return _boolean(self.name, error is None, None if error is None else error.message)


class RegexMatch:
    """`regex_match`: `pattern` is found anywhere in the output (anchor it with `^...$` to match it whole)."""

    name = "regex_match"

    def __init__(self, pattern: Union[str, Pattern[str]]):
        self._pattern = re.compile(pattern)

    def __call__(self, *, output: Any) -> Score:
        return _boolean(self.name, self._pattern.search(as_text(output)) is not None)


def _number(value: Any) -> Optional[float]:
    if isinstance(value, bool):
        return None
    if isinstance(value, str) and not _NUMBER.fullmatch(value):
        return None
    if not isinstance(value, (int, float, str)):
        return None
    number = float(value)
    return number if math.isfinite(number) else None


class NumericClose:
    """`numeric_close`: output and expected output are numbers at most `tolerance` apart."""

    name = "numeric_close"

    def __init__(self, *, tolerance: float = 0.0):
        if tolerance < 0:
            raise ValueError("tolerance must be >= 0")
        self._tolerance = tolerance

    def __call__(self, *, output: Any, expected_output: Optional[Any]) -> Score:
        if expected_output is None:
            return _boolean(self.name, False, "no expected_output to compare")
        actual, expected = _number(output), _number(expected_output)
        if actual is None or expected is None:
            return _boolean(self.name, False, "output and expected_output must both be numbers")
        return _boolean(self.name, abs(actual - expected) <= self._tolerance + _ROUNDING)


__all__: List[str] = ["IsJson", "JsonSchema", "NumericClose", "RegexMatch", "as_text"]
