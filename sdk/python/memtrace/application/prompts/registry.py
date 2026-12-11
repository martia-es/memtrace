"""Prompts of the registry, ready to use from an agent (ADR-068).

`PromptRegistry.get()` returns a `PromptHandle`, not text. Agents usually load their prompts once (in a `lifespan`),
and the version has to be decided *when the prompt is used*, so the handle keeps the version it follows and the
agent calls `handle.compile(...)` on every request:

* `compile()` never touches the network: it reads the version already in memory and substitutes the variables.
* A background thread follows the tag (`If-None-Match`, so an unchanged tag costs an empty `304`), so moving `dev`
  to another version reaches the agent without restarting it.
* If MemTrace is down the last known version keeps serving; at startup, a disk cache or `default=` stand in.
* The same thread tells MemTrace which versions this agent is using, so the dashboard shows the real one.
"""

import logging
import os
import threading
import time
import weakref
from typing import Any, Callable, Dict, Mapping, Optional, Tuple

from memtrace.application.prompts.handle import HandleOwner, Key, PromptHandle
from memtrace.application.prompts.overrides import PlaygroundOverrides
from memtrace.application.prompts.usage import SpanStamper, UsageReporter
from memtrace.domain.prompt import (
    PromptNotFoundError,
    PromptUnavailableError,
    PromptVersion,
    default_tag,
    local_default,
)
from memtrace.ports.outbound.prompts import (
    Fetched,
    PromptCache,
    PromptSource,
    PromptSourceError,
    UsageSink,
    UsedPrompt,
)

logger = logging.getLogger("memtrace")

_MAX_BACKOFF_SECONDS = 300.0
_TICK_SECONDS = 1.0


class PromptRegistry(HandleOwner):
    def __init__(
        self,
        source: Optional[PromptSource],
        *,
        usage: Optional[UsageSink] = None,
        cache: Optional[PromptCache] = None,
        annotate: Optional[Callable[[Mapping[str, Any]], None]] = None,
        environment: Optional[str] = None,
        refresh_seconds: float = 30.0,
        usage_seconds: float = 300.0,
        allow_override: bool = False,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._source = source
        self._cache = cache
        self._environment = (environment or "").strip().lower() or None
        self._refresh_seconds = max(1.0, refresh_seconds)
        self._usage_seconds = max(1.0, usage_seconds)
        self._clock = clock
        self._overrides = PlaygroundOverrides(source, allow_override, clock)
        self._stamper = SpanStamper(annotate)
        self._usage = UsageReporter(usage, self._environment, self._usage_seconds, clock)
        self._handles: Dict[Key, PromptHandle] = {}
        self._lock = threading.RLock()
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._pid = os.getpid()
        _REGISTRIES.add(self)

    # ----- public -----

    def get(
        self, name: str, *, tag: Optional[str] = None, version: Optional[int] = None, default: Optional[str] = None
    ) -> PromptHandle:
        """The handle of a prompt, asking MemTrace once (a few seconds at most) so a wrong name fails at startup.

        `tag` or `version`, not both; with neither, it follows the tag named like `MEMTRACE_ENVIRONMENT` (`dev`, `pre`,
        `pro`). `default` is the text to use if MemTrace cannot be reached and there is no disk cache. Asking again for
        the same prompt returns the same handle.
        """
        if tag is not None and version is not None:
            raise ValueError("Pass tag= or version=, not both")
        if version is not None and version < 1:
            raise ValueError("version must be 1 or greater")
        if tag is None and version is None:
            tag = default_tag(self._environment)
        key: Key = (name, tag, version)
        with self._lock:
            existing = self._handles.get(key)
            if existing is not None:
                return existing
            handle = self._open(key, default)
            self._handles[key] = handle
        self._ensure_thread()
        return handle

    def shutdown(self) -> None:
        self._stop.set()
        thread = self._thread
        if thread is not None and thread is not threading.current_thread():
            thread.join(timeout=2.0)
        self._thread = None

    def run_once(self) -> None:
        """One pass of the background work: follow the tags that are due and report usage. The thread calls it every second."""
        now = self._clock()
        with self._lock:
            handles = list(self._handles.values())
        for handle in handles:
            if not self._is_final(handle) and now >= handle._next_check:
                self._refresh(handle)
        if self._usage.due(now):
            self._usage.report(
                [UsedPrompt(h.name, h.tag, h._current.version) for h in handles if h._current.from_registry]
            )

    # ----- what a handle asks of its owner -----

    def effective_version(self, handle: PromptHandle) -> Tuple[PromptVersion, bool]:
        """The version to use in this request and whether it comes from a playground override (ADR-071)."""
        granted = self._overrides.granted_for(handle.name)
        return (granted, True) if granted is not None else (handle._current, False)

    def note_use(self, version: PromptVersion, playground: bool = False) -> None:
        self._stamper.stamp(version, playground)

    def refresh_handle(self, handle: PromptHandle, force: bool = False) -> None:
        self._refresh(handle, force)

    # ----- opening -----

    def _open(self, key: Key, default: Optional[str]) -> PromptHandle:
        name, tag, version = key
        now = self._clock()
        if self._source is None:
            initial, etag = self._fallback(key, default, reason="MEMTRACE_API_URL is not set"), None
            return PromptHandle(self, key, initial, etag, now + self._refresh_seconds)
        try:
            fetched = self._source.fetch(name, tag, version, None)
            assert fetched is not None  # without an etag the registry always answers with the version
            if self._cache is not None:
                self._cache.store(name, tag, version, fetched.version)
            if fetched.version.draft:
                logger.warning(
                    "[MemTrace] Prompt '%s' v%s is a DRAFT (not reviewed yet). Use it to evaluate, not in production.",
                    name,
                    fetched.version.version,
                )
            return PromptHandle(self, key, fetched.version, fetched.etag, now + self._refresh_seconds)
        except PromptNotFoundError:
            raise
        except PromptSourceError as exc:
            initial = self._fallback(key, default, reason=str(exc))
            # retry soon: the agent should leave the fallback as soon as MemTrace answers
            return PromptHandle(self, key, initial, None, now + min(self._refresh_seconds, 5.0))

    def _fallback(self, key: Key, default: Optional[str], reason: str) -> PromptVersion:
        name, tag, version = key
        cached = self._cache.load(name, tag, version) if self._cache is not None else None
        if cached is not None:
            logger.warning("[MemTrace] Prompt '%s' served from the disk cache (v%s): %s", name, cached.version, reason)
            return cached
        if default is not None:
            logger.warning("[MemTrace] Prompt '%s' using the local default: %s", name, reason)
            return local_default(name, default)
        raise PromptUnavailableError(
            f"Could not load prompt '{name}' from MemTrace and no default= or cache is set: {reason}"
        )

    # ----- following the tag -----

    @staticmethod
    def _is_final(handle: PromptHandle) -> bool:
        """A pinned version never changes: once we hold the real one there is nothing to follow."""
        return handle._key[2] is not None and handle._current.from_registry

    def _refresh(self, handle: PromptHandle, force: bool = False) -> None:
        if self._source is None:
            return
        name, tag, version = handle._key
        try:
            fetched: Optional[Fetched] = self._source.fetch(name, tag, version, None if force else handle._etag)
        except PromptNotFoundError as exc:
            self._failed(handle, f"{exc} (keeping v{handle._current.version})")
            return
        except PromptSourceError as exc:
            self._failed(handle, f"{exc} (keeping v{handle._current.version})")
            return
        handle._failures = 0
        handle._warned = False
        handle._next_check = self._clock() + self._refresh_seconds
        if fetched is None:
            return
        previous = handle._current.version
        handle._current = fetched.version
        handle._etag = fetched.etag
        if self._cache is not None:
            self._cache.store(name, tag, version, fetched.version)
        if previous != fetched.version.version:
            logger.info(
                "[MemTrace] Prompt '%s' %s moved from v%s to v%s",
                name,
                f"tag '{tag}'" if tag else "",
                previous,
                fetched.version.version,
            )
            self._usage.soon()

    def _failed(self, handle: PromptHandle, message: str) -> None:
        handle._failures += 1
        backoff = min(self._refresh_seconds * (2**handle._failures), _MAX_BACKOFF_SECONDS)
        handle._next_check = self._clock() + backoff
        if not handle._warned:  # once per streak: a long outage must not flood the log
            logger.warning("[MemTrace] Could not refresh prompt '%s': %s", handle.name, message)
            handle._warned = True

    # ----- thread -----

    def _ensure_thread(self) -> None:
        if self._source is None:
            return
        with self._lock:
            if self._thread is not None and self._thread.is_alive() and self._pid == os.getpid():
                return
            self._stop = threading.Event()
            self._pid = os.getpid()
            self._thread = threading.Thread(target=self._loop, args=(self._stop,), name="memtrace-prompts", daemon=True)
            self._thread.start()

    def _loop(self, stop: threading.Event) -> None:
        while not stop.wait(min(_TICK_SECONDS, self._refresh_seconds)):
            try:
                self.run_once()
            except Exception as exc:  # the thread must survive anything
                logger.debug("[MemTrace] Prompt refresh pass failed: %s", exc, exc_info=True)

    def _after_fork_in_child(self) -> None:
        # threads do not survive a fork (gunicorn --preload, multiprocessing): the child starts its own on first use
        self._lock = threading.RLock()
        self._thread = None
        self._stop = threading.Event()
        if self._handles:
            self._ensure_thread()


_REGISTRIES: "weakref.WeakSet[PromptRegistry]" = weakref.WeakSet()


def _reset_after_fork() -> None:
    for registry in list(_REGISTRIES):
        registry._after_fork_in_child()


if hasattr(os, "register_at_fork"):
    os.register_at_fork(after_in_child=_reset_after_fork)
