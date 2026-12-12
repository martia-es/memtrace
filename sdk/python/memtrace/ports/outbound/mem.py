"""Outbound port of Mem: where findings are read from and lessons are proposed to (phase 2.2)."""

from abc import ABC, abstractmethod
from typing import List, Optional

from memtrace.domain.lesson import Finding, Lesson, SavedLesson


class MemSourceError(Exception):
    """The Mem source could not be reached or refused the request."""


class MemSource(ABC):
    """Reads Mem's findings and receives proposed lessons. MemTrace's API is one implementation; any other store works."""

    @abstractmethod
    def findings(self, *, since: Optional[str] = None, until: Optional[str] = None) -> List[Finding]:
        """The findings of the last discovery run; ISO dates narrow the range."""

    @abstractmethod
    def save_lesson(self, lesson: Lesson) -> SavedLesson:
        """Proposes `lesson` (it starts as `proposed`; a person reviews it). Raises `MemSourceError` if refused."""

    @abstractmethod
    def close(self) -> None:
        """Releases connections, if any."""
