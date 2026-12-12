"""Outbound port where a proposed prompt is saved as a draft (ADR-072)."""

from abc import ABC, abstractmethod
from typing import Optional, Sequence

from memtrace.domain.prompt import Draft


class PromptDrafts(ABC):
    """Saves drafts; a person publishes them. MemTrace's API is one implementation."""

    @abstractmethod
    def save_draft(
        self,
        name: str,
        content: str,
        *,
        message: str = "",
        based_on: Optional[int] = None,
        trace_ids: Sequence[str] = (),
        cause: Optional[str] = None,
        rationale: str = "",
    ) -> Draft: ...

    @abstractmethod
    def close(self) -> None:
        """Releases connections, if any."""
