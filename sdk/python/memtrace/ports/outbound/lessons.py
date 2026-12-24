"""Where the active lessons of an agent come from."""

from abc import ABC, abstractmethod
from typing import Sequence

from memtrace.domain.lesson import ActiveLessons


class ActiveLessonSource(ABC):
    @abstractmethod
    def fetch_active(
        self, environment: str, tools: Sequence[str], intents: Sequence[str], error_categories: Sequence[str]
    ) -> ActiveLessons:
        """Raises `MemSourceError` if MemTrace cannot be asked."""
        raise NotImplementedError
