"""What the registry tells others about the prompts in use: the current span and MemTrace."""

import logging
from typing import Any, Callable, Mapping, Optional, Sequence

from memtrace.domain.prompt import PLAYGROUND_ATTRIBUTE, PROMPT_NAME_ATTRIBUTE, PROMPT_VERSION_ATTRIBUTE, PromptVersion
from memtrace.ports.outbound.prompts import PromptSourceError, UsageSink, UsedPrompt

logger = logging.getLogger("memtrace")

_RETRY_SECONDS = 60.0


class SpanStamper:
    """Stamps the prompt name and version on the current span: what links a trace to the version that produced it."""

    def __init__(self, annotate: Optional[Callable[[Mapping[str, Any]], None]]) -> None:
        self._annotate = annotate

    def stamp(self, version: PromptVersion, playground: bool = False) -> None:
        if self._annotate is None or not version.from_registry:
            return
        try:
            attributes = {PROMPT_NAME_ATTRIBUTE: version.name, PROMPT_VERSION_ATTRIBUTE: version.version}
            if playground:
                attributes[PLAYGROUND_ATTRIBUTE] = True
            self._annotate(attributes)
        except Exception as exc:  # instrumentation never breaks the agent
            logger.debug("[MemTrace] Could not stamp the prompt on the span: %s", exc)


class UsageReporter:
    """Tells MemTrace which versions this agent is using, on a schedule."""

    def __init__(
        self, sink: Optional[UsageSink], environment: Optional[str], seconds: float, clock: Callable[[], float]
    ) -> None:
        self._sink = sink
        self._environment = environment
        self._seconds = seconds
        self._clock = clock
        self._next = 0.0

    def due(self, now: float) -> bool:
        return self._sink is not None and now >= self._next

    def soon(self) -> None:
        """A version moved: report at the next pass."""
        self._next = 0.0

    def report(self, items: Sequence[UsedPrompt]) -> None:
        if not items:
            self._next = self._clock() + self._seconds
            return
        try:
            assert self._sink is not None
            self._sink.report(self._environment, list(items))
            self._next = self._clock() + self._seconds
        except PromptSourceError as exc:
            self._next = self._clock() + min(_RETRY_SECONDS, self._seconds)
            logger.debug("[MemTrace] Could not report prompt usage: %s", exc)
