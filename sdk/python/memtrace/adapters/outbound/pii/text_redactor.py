"""Redactor that applies a `str -> str` function to every string of a span's content. No extra needed."""

from typing import Any, Callable

from memtrace.ports.outbound.redaction import PiiRedactor

_MAX_DEPTH = 64


class TextRedactor(PiiRedactor):
    """Applies `transform` to every string found in text or JSON-compatible data (dicts, lists of messages, tool
    arguments…) and keeps the structure. Dictionary keys are left untouched."""

    def __init__(self, transform: Callable[[str], str]) -> None:
        self._transform = transform

    def redact(self, value: Any) -> Any:
        return self._walk(value)

    def _walk(self, value: Any, depth: int = 0) -> Any:
        if isinstance(value, str):
            return self._transform(value)
        if depth >= _MAX_DEPTH:
            return value
        if isinstance(value, dict):
            return {k: self._walk(v, depth + 1) for k, v in value.items()}
        if isinstance(value, (list, tuple)):
            return [self._walk(v, depth + 1) for v in value]
        return value
