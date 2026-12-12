"""An end user's vote on an agent's answer (ADR-062)."""

from typing import Union

Rating = Union[int, str]
_RATINGS = {"up": 1, "down": -1, 1: 1, -1: -1}


def rating_value(rating: Rating) -> int:
    """1 or -1. Raises `ValueError` for anything else."""
    if rating not in _RATINGS:
        raise ValueError("rating must be 'up', 'down', 1 or -1")
    return _RATINGS[rating]
