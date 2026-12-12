"""The prompt a agent keeps and compiles per request (ADR-068)."""

from abc import ABC, abstractmethod
from typing import Any, Callable, Optional, Tuple

from memtrace.domain.prompt import PromptVersion, render

Key = Tuple[str, Optional[str], Optional[int]]  # (name, tag, pinned version)


class HandleOwner(ABC):
    """What a handle needs from the registry that created it."""

    @abstractmethod
    def effective_version(self, handle: "PromptHandle") -> Tuple[PromptVersion, bool]: ...

    @abstractmethod
    def note_use(self, version: PromptVersion, playground: bool = False) -> None: ...

    @abstractmethod
    def refresh_handle(self, handle: "PromptHandle", force: bool = False) -> None: ...


class PromptHandle:
    """A prompt of the registry that keeps following its tag (or stays on a fixed version).

    Keep it (module level, `lifespan`) and call `compile()` per request.
    """

    def __init__(
        self, owner: HandleOwner, key: Key, current: PromptVersion, etag: Optional[str], next_check: float
    ) -> None:
        self._owner = owner
        self._key = key
        self._current = current
        self._etag = etag
        self._next_check = next_check
        self._failures = 0
        self._warned = False

    @property
    def name(self) -> str:
        return self._key[0]

    @property
    def tag(self) -> Optional[str]:
        """The tag this handle follows; `None` when it is pinned to a version."""
        return self._key[1]

    @property
    def version(self) -> int:
        """Number of the version in use now (0 = the local `default=`, MemTrace was not reachable)."""
        return self._current.version

    @property
    def content(self) -> str:
        """The raw text in use now, with its `{{variables}}`."""
        return self._current.content

    @property
    def variables(self) -> Tuple[str, ...]:
        return self._current.variables

    def compile(self, **values: Any) -> str:
        """The text of the version in use, with `{{name}}` replaced by `str(values[name])`.

        Raises `MissingVariableError` if the prompt uses a variable that is not given. Also stamps the prompt name and
        version on the current span, which is what links a trace to the version that produced it.
        """
        current, playground = self._owner.effective_version(
            self
        )  # one read: a refresh in the middle cannot mix two versions
        text = render(current, values)
        self._owner.note_use(current, playground)
        return text

    def as_callable(self, **values: Any) -> Callable[..., str]:
        """A function that returns `compile(**values)` each time it is called, ignoring the arguments it receives.

        For frameworks that take the prompt as a function evaluated on every run instead of as a string (the string
        would freeze the version at the moment the agent was built).
        """

        def prompt(*_args: Any, **_kwargs: Any) -> str:
            return self.compile(**values)

        return prompt

    def refresh(self) -> bool:
        """Checks the registry now. Returns `True` if the version changed."""
        before = self._current.version
        self._owner.refresh_handle(self, force=True)
        return self._current.version != before

    def __repr__(self) -> str:
        follows = f"tag={self.tag!r}" if self.tag else f"version={self._key[2]}"
        return f"<PromptHandle {self.name!r} {follows} -> v{self.version}>"
