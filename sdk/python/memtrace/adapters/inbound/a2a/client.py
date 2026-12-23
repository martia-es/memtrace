"""A span for every message sent to another agent with the `a2a-sdk` client, named from its agent card (ADR-053)."""

import functools
import logging
from typing import Any

from memtrace.adapters.inbound.shared.patching import patch_once
from memtrace.domain import semconv as sc
from memtrace.domain.model import StepType
from memtrace.ports.inbound.tracing import get_tracing

logger = logging.getLogger("memtrace")


def _wrap(original: Any) -> Any:
    @functools.wraps(original)
    async def send_message(self: Any, *args: Any, **kwargs: Any) -> Any:
        name = getattr(getattr(self, "_card", None), "name", None)
        if not name:
            async for event in original(self, *args, **kwargs):
                yield event
            return
        # `start_run` and not a context manager: the generator may be resumed and closed from another context
        tracing = get_tracing()
        run_id = tracing.start_run(f"a2a: {name}", StepType.AGENT, attributes={sc.MEMTRACE_PEER_AGENT: name})
        error = None
        try:
            async for event in original(self, *args, **kwargs):
                yield event
        except Exception as exc:
            error = exc
            raise
        finally:
            if run_id is not None:
                tracing.end_run(run_id, error=error)

    return send_message


def instrument_a2a_client() -> None:
    """Does nothing if `a2a-sdk` is not installed. Safe to call more than once."""
    try:
        from a2a.client.base_client import BaseClient
    except ImportError:
        return
    if patch_once(BaseClient, "send_message", _wrap):
        logger.info("[MemTrace] A2A calls will be traced")
