"""Playground overrides: the version a one-request token grants for a prompt (ADR-071)."""

import logging
from typing import Callable, Dict, Optional, Tuple

from memtrace.application.prompts.playground import current_override
from memtrace.domain.prompt import PromptVersion, is_override_token
from memtrace.ports.outbound.prompts import PromptSource, PromptSourceError

logger = logging.getLogger("memtrace")

_CACHE_SECONDS = 300.0
_CACHE_SIZE = 64


class PlaygroundOverrides:
    """Honored only if the agent opted in, the request carries a token and MemTrace grants it for this very prompt.

    Anything else — no opt-in, no token, an unknown or expired token, MemTrace unreachable — yields `None`, so the
    caller serves the normal version: a playground can never break a request.
    """

    def __init__(self, source: Optional[PromptSource], enabled: bool, clock: Callable[[], float]) -> None:
        self._source = source
        self._enabled = enabled
        self._clock = clock
        # (prompt, token) -> (expires, version or None when MemTrace rejected the token)
        self._cache: Dict[Tuple[str, str], Tuple[float, Optional[PromptVersion]]] = {}

    def granted_for(self, name: str) -> Optional[PromptVersion]:
        token = current_override() if self._enabled and self._source is not None else None
        if token is None or not is_override_token(token):
            return None
        key = (name, token)
        now = self._clock()
        cached = self._cache.get(key)
        if cached is not None and cached[0] > now:
            return cached[1]
        granted: Optional[PromptVersion] = None
        try:
            assert self._source is not None
            granted = self._source.fetch_override(name, token)
            if granted is None:
                logger.warning(
                    "[MemTrace] The playground override for prompt '%s' was not accepted by MemTrace; using the normal version",
                    name,
                )
        except PromptSourceError as exc:
            logger.warning(
                "[MemTrace] Could not get the playground override of prompt '%s' (%s); using the normal version",
                name,
                exc,
            )
            return None  # transient: do not cache the failure
        self._remember(key, granted, now)
        return granted

    def _remember(self, key: Tuple[str, str], granted: Optional[PromptVersion], now: float) -> None:
        if len(self._cache) >= _CACHE_SIZE:
            self._cache = {k: v for k, v in self._cache.items() if v[0] > now}
            if len(self._cache) >= _CACHE_SIZE:
                self._cache.clear()
        self._cache[key] = (now + _CACHE_SECONDS, granted)
