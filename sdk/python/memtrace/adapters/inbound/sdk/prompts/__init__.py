"""Prompts of the MemTrace registry, versioned and tagged per environment (ADR-067, ADR-068).

Load them once (module level or `lifespan`) and compile them on every request::

    from memtrace import prompts

    weather = prompts.get("weather-system")            # follows the tag named like MEMTRACE_ENVIRONMENT (dev, pre, pro)
    ...
    system = weather.compile(city=city)                # per request: in memory, no network

`get()` returns a handle, not text, so moving the tag in MemTrace changes what the agent uses within seconds, without
restarting it. Each `compile()` also stamps the prompt name and version on the current span, which links the trace to
the version that produced it. Needs `pip install 'memtrace-ai[eval]'`, `MEMTRACE_API_URL` (with the experiment id) and
`MEMTRACE_API_KEY`; the prompt must belong to that agent in MemTrace.
"""

import asyncio
from typing import Any, ContextManager, Optional, Sequence

from memtrace.adapters.inbound.asgi import PromptOverrideMiddleware
from memtrace.application.prompts.drafts import propose_draft
from memtrace.application.prompts.fix import FixCase, FixProposal, FixProposalError, suggest_fix
from memtrace.application.prompts.handle import PromptHandle
from memtrace.application.prompts.playground import use_override
from memtrace.dependency_container import get_prompt_registry
from memtrace.domain.prompt import (
    Draft,
    MissingVariableError,
    PromptError,
    PromptNotFoundError,
    PromptUnavailableError,
)
from memtrace.ports.outbound.evaluation import LLMClient

__all__ = [
    "get",
    "aget",
    "override",
    "PromptOverrideMiddleware",
    "FixCase",
    "FixProposal",
    "FixProposalError",
    "suggest_fix",
    "save_draft",
    "propose_fix",
    "Draft",
    "PromptHandle",
    "PromptError",
    "PromptNotFoundError",
    "PromptUnavailableError",
    "MissingVariableError",
]


def get(
    name: str, *, tag: Optional[str] = None, version: Optional[int] = None, default: Optional[str] = None
) -> PromptHandle:
    """The handle of prompt `name`, loaded now so a mistake fails at startup (it waits a few seconds at most).

    `tag` or `version`, not both. With neither, it follows the tag named like `MEMTRACE_ENVIRONMENT`. A `version` is
    fixed forever; a `tag` is followed: when it moves in MemTrace the handle switches on its own.

    `default` is the text to use if MemTrace cannot be reached and no disk cache exists (`MEMTRACE_PROMPT_CACHE_DIR`);
    the handle leaves it as soon as MemTrace answers. Without a default, that situation raises
    `PromptUnavailableError`. A prompt, tag or version that does not exist always raises `PromptNotFoundError`.
    """
    return get_prompt_registry().get(name, tag=tag, version=version, default=default)


async def aget(
    name: str, *, tag: Optional[str] = None, version: Optional[int] = None, default: Optional[str] = None
) -> PromptHandle:
    """`get()` for async code (a FastAPI `lifespan`): the wait for MemTrace happens in a thread, not in the event loop."""
    return await asyncio.to_thread(get, name, tag=tag, version=version, default=default)


def override(token: Optional[str]) -> ContextManager[None]:
    """Runs a block as if MemTrace's playground had asked for it: `compile()` inside it uses the version `token` grants.

    For frameworks without ASGI (Flask, Django, a queue worker): read the `x-memtrace-prompt-override` header yourself and
    wrap the handling of the request. Needs `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`; otherwise it changes nothing.
    ``with prompts.override(request.headers.get("x-memtrace-prompt-override")): ...``
    """
    return use_override(token)


def save_draft(
    name: str,
    content: str,
    *,
    rationale: str = "",
    cause: Optional[str] = None,
    trace_ids: Sequence[str] = (),
    message: str = "",
    based_on: Optional[int] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
) -> Draft:
    """Saves `content` as a **draft** of prompt `name` (it must belong to this agent in MemTrace).

    A draft can be tried in the playground and evaluated (ask for it by number with `prompts.get(name, version=N)`), but it
    receives no tag and nothing publishes it by itself: a person reviews it in MemTrace and publishes or discards it.
    Needs `pip install 'memtrace-ai[eval]'`, `MEMTRACE_API_URL` and `MEMTRACE_API_KEY`.
    """
    from memtrace.adapters.outbound.http.prompt_client import HttpPromptClient

    client = HttpPromptClient(base_url, api_key, transport=transport)
    try:
        return client.save_draft(
            name, content, message=message, based_on=based_on, trace_ids=trace_ids, cause=cause, rationale=rationale
        )
    finally:
        client.close()


def propose_fix(
    name: str,
    cases: Sequence[FixCase],
    llm: LLMClient,
    *,
    tag: Optional[str] = None,
    version: Optional[int] = None,
    instructions: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
) -> Draft:
    """Reads the current version of prompt `name`, asks **your** LLM (`llm`) how to fix `cases`, and saves the result as a draft.

    `cases` are the failures to fix: ``FixCase(input="...", error="...", output="...", trace_id="...")``. `llm` is anything with
    ``complete(system=..., prompt=..., model=...)`` (the same shape as the judges' client, e.g. `AnthropicJudgeClient`):
    MemTrace never sees your provider key, and the cases are sent to the provider you choose. Nothing is published: the
    returned draft has to be reviewed, tested and published by a person. Raises `FixProposalError` if the model's proposal
    would break the agent (it changes the `{{variables}}`, or does not change anything).
    """
    from memtrace.adapters.outbound.http.prompt_client import HttpPromptClient

    handle = get(name, tag=tag, version=version)
    drafts = HttpPromptClient(base_url, api_key, transport=transport)
    try:
        return propose_draft(name, handle, cases, llm, drafts, instructions=instructions, model=model)
    finally:
        drafts.close()
