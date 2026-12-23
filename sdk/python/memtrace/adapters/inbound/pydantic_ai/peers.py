"""Names the sub-agent on the span that runs it: a Pydantic AI agent called while another one is running (ADR-053)."""

import contextlib
import functools
import logging
from contextvars import ContextVar
from typing import Any, Optional

from memtrace.adapters.inbound.shared.patching import patch_once
from memtrace.domain import semconv as sc
from memtrace.ports.inbound.tracing import get_tracing

logger = logging.getLogger("memtrace")

_running: ContextVar[Optional[str]] = ContextVar("memtrace_pydantic_agent", default=None)


def _wrap(original: Any) -> Any:
    @contextlib.asynccontextmanager
    @functools.wraps(original)
    async def iter_run(self: Any, *args: Any, **kwargs: Any) -> Any:
        caller = _running.get()
        name = getattr(self, "name", None)
        # here the current span is still the caller's one (its tool span), not the sub-agent's
        if caller is not None and name and name != caller:
            get_tracing().annotate_current({sc.MEMTRACE_PEER_AGENT: name})
        token = _running.set(name or "agent")
        try:
            async with original(self, *args, **kwargs) as run:
                yield run
        finally:
            _running.reset(token)

    return iter_run


def instrument_sub_agents() -> None:
    from pydantic_ai import Agent

    if patch_once(Agent, "iter", _wrap):
        logger.info("[MemTrace] Pydantic AI sub-agent calls will be named")
