"""Outbound port for the user's own anonymization of personal data (ADR-021)."""

from abc import ABC, abstractmethod
from typing import Any


class PiiRedactor(ABC):
    """Anonymizes personal data in span content before it leaves the process.

    Secrets are masked by the SDK itself; this is for data with no recognizable shape (names, emails…).
    A redactor receives text or JSON-compatible data and returns what to keep. If it raises, the content is dropped.
    """

    @abstractmethod
    def redact(self, value: Any) -> Any:
        """Returns `value` with its personal data removed."""
