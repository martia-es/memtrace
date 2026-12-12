"""Outbound ports of the prompt registry (ADR-068)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional, Sequence

from memtrace.domain.prompt import PromptVersion


class PromptSourceError(Exception):
    """The registry could not be reached or answered with a server error. Transient: the last known version keeps serving."""


@dataclass(frozen=True)
class Fetched:
    version: PromptVersion
    etag: Optional[str]


# `None` returned by `fetch` means "not modified": the version the caller already has is still the right one.
class PromptSource(ABC):
    @abstractmethod
    def fetch(self, name: str, tag: Optional[str], version: Optional[int], etag: Optional[str]) -> Optional[Fetched]:
        """Asks for a prompt by tag or by version.

        Raises `PromptNotFoundError` when it does not exist for this agent, `PromptSourceError` on transient failures.
        """

    @abstractmethod
    def fetch_override(self, name: str, token: str) -> Optional[PromptVersion]:
        """The version a playground token grants for prompt `name`, or `None` if MemTrace does not recognize it (expired,
        another agent's, another prompt's). Raises `PromptSourceError` on transient failures."""


@dataclass(frozen=True)
class UsedPrompt:
    name: str
    tag: Optional[str]
    version: int


class UsageSink(ABC):
    @abstractmethod
    def report(self, environment: Optional[str], items: Sequence[UsedPrompt]) -> None:
        """Tells MemTrace which versions this agent is using. Raises `PromptSourceError` on transient failures."""


class PromptCache(ABC):
    """Last known version of each (prompt, tag/version) on disk, so an agent can start while MemTrace is down."""

    @abstractmethod
    def load(self, name: str, tag: Optional[str], version: Optional[int]) -> Optional[PromptVersion]: ...

    @abstractmethod
    def store(self, name: str, tag: Optional[str], version: Optional[int], value: PromptVersion) -> None: ...
