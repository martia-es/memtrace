"""`Similarity`: how close in meaning output and expected output are, by comparing their embeddings."""

import math
from typing import Any, List, Optional, Sequence

from memtrace.application.evaluators.text import as_text
from memtrace.domain.evaluation import Score
from memtrace.ports.outbound.evaluation import EmbeddingClient


def _cosine(a: Sequence[float], b: Sequence[float]) -> float:
    norm = math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
    if len(a) != len(b) or norm == 0:
        raise ValueError("the embedding client returned vectors that cannot be compared")
    return sum(x * y for x, y in zip(a, b)) / norm


class Similarity:
    """`similarity`: cosine similarity of the two embeddings, from 0 to 1. One `client.embed` call per item.

    Items without `expected_output` get no score. An empty output scores 0 without calling the client.
    """

    name = "similarity"

    def __init__(self, *, client: EmbeddingClient):
        self._client = client

    def __call__(self, *, output: Any, expected_output: Optional[Any]) -> List[Score]:
        if expected_output is None:
            return []
        texts = [as_text(output), as_text(expected_output)]
        value = 0.0
        if all(t.strip() for t in texts):
            actual, expected = self._client.embed(texts=texts)
            value = min(1.0, max(0.0, _cosine(actual, expected)))
        return [Score(name=self.name, value=value, data_type="numeric")]
