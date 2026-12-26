"""Where the active lessons of an agent come from."""

from abc import ABC, abstractmethod
from typing import Optional, Sequence

from memtrace.domain.lesson import ActiveLessons


class ActiveLessonSource(ABC):
    @abstractmethod
    def fetch_active(
        self,
        environment: str,
        tools: Sequence[str],
        intents: Sequence[str],
        error_categories: Sequence[str],
        override: Optional[str] = None,
    ) -> ActiveLessons:
        """Raises `MemSourceError` if MemTrace cannot be asked."""
        raise NotImplementedError
