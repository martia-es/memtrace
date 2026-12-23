"""Automatic LangChain / LangGraph instrumentation through OpenTelemetry's instrumentor."""

import logging
import os
from typing import Optional

from memtrace.adapters.inbound.langchain.mcp import instrument_mcp_adapters
from memtrace.adapters.inbound.langchain.normalization import LangChainSpanNormalizer
from memtrace.adapters.inbound.shared.auto_instrumentation import resolve_tracer_provider
from memtrace.application.tracing.span_normalization import register_span_normalizer
from memtrace.ports.inbound.tracing import Tracing

logger = logging.getLogger("memtrace")

_INSTALL_HINT = "pip install 'memtrace-ai[langchain]'"
_CONTENT_ENV = "TRACELOOP_TRACE_CONTENT"  # honored by opentelemetry-instrumentation-langchain


def enable_langchain_instrumentation(service: Optional[Tracing] = None) -> None:
    """Enables automatic LangChain / LangGraph instrumentation (no callbacks needed).

    Requires: pip install 'memtrace-ai[langchain]'. Raises ImportError if it is missing.

    Spans go to the tracer configured by `init_tracer`, and prompts/completions are only
    recorded unless MEMTRACE_CAPTURE_CONTENT=false. Safe to call more than once. It is an alternative to
    MemTraceCallbackHandler; use one of them, not both, or every run is traced twice.
    """
    try:
        from opentelemetry.instrumentation.langchain import LangchainInstrumentor
    except ImportError as exc:
        raise ImportError(f"LangChain instrumentation requires: {_INSTALL_HINT}") from exc

    # provider is process-wide, survives shutdown()/init_tracer()
    service, provider = resolve_tracer_provider("LangChain", service)
    if provider is None:
        return

    # Respect the privacy default of ADR-004 unless the user set the instrumentor's own switch
    os.environ.setdefault(_CONTENT_ENV, "true" if service.captures_content else "false")

    instrument_mcp_adapters()
    register_span_normalizer(LangChainSpanNormalizer())
    instrumentor = LangchainInstrumentor()
    if instrumentor.is_instrumented_by_opentelemetry:
        # Already bound to MemTrace's switchable provider, which follows init_tracer()/shutdown()
        logger.debug("[MemTrace] LangChain auto-instrumentation was already enabled")
        return
    instrumentor.instrument(tracer_provider=provider)
    logger.info("[MemTrace] LangChain auto-instrumentation enabled")
