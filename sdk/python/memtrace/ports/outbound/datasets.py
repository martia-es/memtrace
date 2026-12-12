"""Outbound port that creates a dataset from items the caller holds."""

from abc import ABC, abstractmethod
from typing import Any, Mapping, Sequence


class DatasetPublisher(ABC):
    """Creates datasets. MemTrace's API is one implementation."""

    @abstractmethod
    def publish(self, name: str, items: Sequence[Mapping[str, Any]]) -> str:
        """Creates a dataset with `items` (`input`, `expected_output`?, `metadata`?) and returns its id."""
