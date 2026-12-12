"""`override`: the playground's version of a prompt, for code without ASGI."""

from typing import ContextManager, Optional

from memtrace.application.prompts.playground import use_override


def override(token: Optional[str]) -> ContextManager[None]:
    """Runs a block as if MemTrace's playground had asked for it: `compile()` inside it uses the version `token` grants.

    For frameworks without ASGI (Flask, Django, a queue worker): read the `x-memtrace-prompt-override` header yourself and
    wrap the handling of the request. Needs `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`; otherwise it changes nothing.
    ``with prompts.override(request.headers.get("x-memtrace-prompt-override")): ...``
    """
    return use_override(token)
