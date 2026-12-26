"""The active lessons an agent reads on each request: cached, and never a reason for the agent to fail."""

import logging
import threading
import time
from typing import Any, Callable, Dict, Mapping, Optional, Sequence, Tuple

from memtrace.domain.lesson import LESSONS_ATTRIBUTE, ActiveLessons
from memtrace.domain.prompt import PLAYGROUND_ATTRIBUTE, is_override_token
from memtrace.ports.outbound.lessons import ActiveLessonSource

logger = logging.getLogger("memtrace")

_CACHE_SECONDS = 60.0
_RETRY_SECONDS = 5.0
_CACHE_SIZE = 256

_Key = Tuple[str, Tuple[str, ...], Tuple[str, ...], Tuple[str, ...]]


class LessonReader:
    def __init__(
        self,
        source: Optional[ActiveLessonSource],
        *,
        environment: Optional[str] = None,
        annotate: Optional[Callable[[Mapping[str, Any]], None]] = None,
        clock: Callable[[], float] = time.monotonic,
        override: Callable[[], Optional[str]] = lambda: None,
    ) -> None:
        self._source = source
        self._environment = (environment or "").strip().lower() or None
        self._annotate = annotate
        self._clock = clock
        self._override = override
        self._cache: Dict[_Key, Tuple[float, ActiveLessons]] = {}
        self._lock = threading.Lock()

    def get(
        self,
        *,
        tools: Sequence[str] = (),
        intents: Sequence[str] = (),
        error_categories: Sequence[str] = (),
        environment: Optional[str] = None,
    ) -> ActiveLessons:
        env = (environment or "").strip().lower() or self._environment
        if env is None:
            logger.warning("[MemTrace] No lessons: set MEMTRACE_ENVIRONMENT or pass environment=")
            return ActiveLessons()
        if self._source is None:
            return ActiveLessons()
        token = self._override()
        if token is not None and is_override_token(token):
            return self._trying(env, tools, intents, error_categories, token)
        key: _Key = (env, tuple(sorted(tools)), tuple(sorted(intents)), tuple(sorted(error_categories)))
        now = self._clock()
        with self._lock:
            cached = self._cache.get(key)
        if cached is not None and cached[0] > now:
            lessons = cached[1]
        else:
            try:
                lessons, until = self._source.fetch_active(*key), now + _CACHE_SECONDS
            except Exception as exc:
                lessons = cached[1] if cached is not None else ActiveLessons()
                until = now + _RETRY_SECONDS
                logger.warning("[MemTrace] Could not load the lessons, using the last known ones: %s", exc)
            with self._lock:
                if len(self._cache) >= _CACHE_SIZE:
                    self._cache.clear()
                self._cache[key] = (until, lessons)
        if lessons.items and self._annotate is not None:
            self._annotate({LESSONS_ATTRIBUTE: ",".join(f"{i.id}@{i.version}" for i in lessons.items)})
        return lessons

    def _trying(
        self, env: str, tools: Sequence[str], intents: Sequence[str], error_categories: Sequence[str], token: str
    ) -> ActiveLessons:
        """MemTrace is trying a rule (ADR-071): never cached, and the run is marked so it does not count."""
        assert self._source is not None
        try:
            lessons = self._source.fetch_active(
                env, tuple(sorted(tools)), tuple(sorted(intents)), tuple(sorted(error_categories)), token
            )
        except Exception as exc:
            logger.warning("[MemTrace] Could not load the lesson being tried: %s", exc)
            return ActiveLessons()
        if self._annotate is not None:
            attributes: Dict[str, Any] = {PLAYGROUND_ATTRIBUTE: True}
            if lessons.items:
                attributes[LESSONS_ATTRIBUTE] = ",".join(f"{i.id}@{i.version}" for i in lessons.items)
            self._annotate(attributes)
        return lessons
