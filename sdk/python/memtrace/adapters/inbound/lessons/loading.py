"""`get` / `aget`: the rules for this request."""

import asyncio
from typing import Optional, Sequence

from memtrace.dependency_container import get_lesson_reader
from memtrace.domain.lesson import ActiveLessons


def get(
    *,
    tools: Sequence[str] = (),
    intents: Sequence[str] = (),
    error_categories: Sequence[str] = (),
    environment: Optional[str] = None,
) -> ActiveLessons:
    return get_lesson_reader().get(
        tools=tools, intents=intents, error_categories=error_categories, environment=environment
    )


async def aget(
    *,
    tools: Sequence[str] = (),
    intents: Sequence[str] = (),
    error_categories: Sequence[str] = (),
    environment: Optional[str] = None,
) -> ActiveLessons:
    """`get()` for async code: the request to MemTrace happens in a thread, keeping the current span."""
    return await asyncio.to_thread(
        get, tools=tools, intents=intents, error_categories=error_categories, environment=environment
    )
