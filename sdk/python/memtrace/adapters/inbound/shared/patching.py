"""Wraps a function of a third-party library once."""

from typing import Any, Callable

_PATCHED = "_memtrace_patched"


def patch_once(owner: Any, name: str, wrap: Callable[[Any], Any]) -> bool:
    """Replaces `owner.name` with `wrap(original)`. False if it does not exist or is already wrapped."""
    original = getattr(owner, name, None)
    if original is None or getattr(original, _PATCHED, False):
        return False
    wrapped = wrap(original)
    setattr(wrapped, _PATCHED, True)
    setattr(owner, name, wrapped)
    return True
