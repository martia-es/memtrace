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

from memtrace.adapters.inbound.sdk.prompts.api import (
    Draft,
    FixCase,
    FixProposal,
    FixProposalError,
    MissingVariableError,
    PromptError,
    PromptHandle,
    PromptNotFoundError,
    PromptOverrideMiddleware,
    PromptUnavailableError,
    aget,
    get,
    override,
    propose_fix,
    save_draft,
    suggest_fix,
)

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
