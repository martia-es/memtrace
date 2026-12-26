"""Composition root: the only place that chooses which concrete adapters get wired."""

import logging
import threading
from collections.abc import Mapping
from typing import Any, Dict, Optional

from memtrace.adapters.inbound.a2a.client import instrument_a2a_client
from memtrace.application.lessons.reader import LessonReader
from memtrace.application.prompts.playground import current_override
from memtrace.application.prompts.registry import PromptRegistry
from memtrace.application.settings import default_endpoint, settings
from memtrace.application.tracing.diagnostics import TracingDiagnostics, TracingStatus
from memtrace.application.tracing.service import TracingService
from memtrace.domain.model import CapturePolicy
from memtrace.domain.redaction import Redactor
from memtrace.domain.serialization import DEFAULT_SENSITIVE_KEYS
from memtrace.ports.inbound.tracing import register_tracing
from memtrace.ports.outbound.redaction import PiiRedactor
from memtrace.ports.outbound.tracing import SpanPort

logger = logging.getLogger("memtrace")

_lock = threading.Lock()
_service: Optional[TracingService] = None
_init_args: Dict[str, Any] = {}
_prompt_registry: Optional[PromptRegistry] = None
_lesson_reader: Optional[LessonReader] = None
_diagnostics = TracingDiagnostics()


def _build_port(
    service_name: Optional[str],
    endpoint: Optional[str],
    protocol: Optional[str],
    headers: Optional[Mapping[str, str]],
    span_exporter: Any,
    redactor: Redactor,
    diagnostics: TracingDiagnostics,
) -> SpanPort:
    from memtrace.adapters.outbound.noop.tracing import NoopSpanPort

    if not settings.enabled:
        diagnostics.set_state("disabled")
        logger.info("[MemTrace] Disabled (MEMTRACE_ENABLED=false).")
        return NoopSpanPort()
    try:
        from memtrace.adapters.outbound.otel.tracing.factory import (
            OtelConfig,
            create_otel_adapter,
        )
        from memtrace.adapters.outbound.otel.tracing.switchable_provider import SHARED_PROVIDER

        proto = protocol or settings.protocol
        revision, revision_dirty = settings.revision
        config = OtelConfig(
            service_name=service_name or settings.service_name,
            endpoint=endpoint or settings.otlp_endpoint or default_endpoint(proto),
            protocol=proto,
            headers=dict(headers) if headers is not None else (settings.otlp_headers or None),
            service_version=settings.service_version,
            environment=settings.environment,
            revision=revision,
            revision_dirty=revision_dirty,
            export_timeout_ms=settings.export_timeout_ms,
            batch_max_queue_size=settings.batch_max_queue_size,
            batch_schedule_delay_ms=settings.batch_schedule_delay_ms,
            batch_max_export_size=settings.batch_max_export_size,
        )
        port = create_otel_adapter(config, span_exporter, redactor, SHARED_PROVIDER, diagnostics)
        diagnostics.set_state("active")
        if span_exporter is None:
            logger.info("[MemTrace] Exporting traces to %s (%s)", config.endpoint, proto)
        return port
    except Exception as exc:  # includes the ImportError of OpenTelemetry
        diagnostics.set_state("initialization_error", "initialization_failed")
        logger.warning("[MemTrace] OTel backend unavailable (%s). Running as no-op.", exc)
        return NoopSpanPort()


def _warn_ignored_arguments(explicit: Dict[str, Any]) -> None:
    changed = sorted(k for k, v in explicit.items() if _init_args.get(k) != v)
    if changed:
        logger.warning(
            "[MemTrace] init_tracer() ignored %s: the tracer is already initialized "
            "(possibly implicitly by an instrumented call made before init_tracer). "
            "Call shutdown() first to reconfigure it.",
            ", ".join(changed),
        )


def init_tracer(
    service_name: Optional[str] = None,
    endpoint: Optional[str] = None,
    span_ttl_seconds: Optional[int] = None,
    protocol: Optional[str] = None,
    headers: Optional[Mapping[str, str]] = None,
    span_exporter: Any = None,
    redact: Optional[PiiRedactor] = None,
) -> TracingService:
    """Initializes MemTrace. Idempotent and never raises.

    `protocol`: "http/protobuf" (default) or "grpc" (needs the `grpc` extra). `span_exporter` replaces OTLP (tests).
    `redact`: optional `PiiRedactor` for personal data that has no recognizable shape. It runs on every
    exported span, after the built-in masking of secrets (by key and by value, see ADR-021), and
    receives JSON-compatible data or text and returns what to keep.

    Calling it again while already initialized returns the existing service; arguments that
    differ from the first call are ignored with a warning.
    """
    global _service, _init_args, _diagnostics
    explicit = {
        k: v
        for k, v in dict(
            service_name=service_name,
            endpoint=endpoint,
            span_ttl_seconds=span_ttl_seconds,
            protocol=protocol,
            headers=dict(headers) if headers is not None else None,
            span_exporter=span_exporter,
            redact=redact,
        ).items()
        if v is not None
    }
    redact_keys = DEFAULT_SENSITIVE_KEYS + settings.redact_keys
    with _lock:
        if _service is None:
            _diagnostics = TracingDiagnostics()
            _init_args = explicit
            _service = TracingService(
                port=_build_port(
                    service_name,
                    endpoint,
                    protocol,
                    headers,
                    span_exporter,
                    Redactor(redact_keys, redact.redact if redact is not None else None),
                    _diagnostics,
                ),
                capture=CapturePolicy(
                    enabled=settings.capture_content,
                    max_length=settings.max_content_length,
                    redact_keys=redact_keys,
                ),
                span_ttl_seconds=span_ttl_seconds if span_ttl_seconds is not None else settings.span_ttl_seconds,
                max_active_runs=settings.max_active_runs,
            )
            instrument_a2a_client()
        else:
            _warn_ignored_arguments(explicit)
        return _service


def active_service() -> Optional[TracingService]:
    """The tracer only if `init_tracer` already ran: never initializes anything as a side effect."""
    return _service


def tracing_status() -> TracingStatus:
    """Return local lifecycle and export-batch diagnostics without initializing tracing."""
    return _diagnostics.snapshot()


def get_service() -> TracingService:
    """The active service, initializing it from the environment if `init_tracer` was not called."""
    return _service or init_tracer()


def _annotate_current_span(attributes: Mapping[str, Any]) -> None:
    """Stamps attributes on the current span if tracing is on. Looked up at call time: prompts may load before `init_tracer`."""
    service = _service
    if service is not None:
        service.annotate_current(attributes)


def get_prompt_registry() -> PromptRegistry:
    """The prompt registry of this process, built from the environment on first use.

    It does not depend on tracing being enabled: prompts are application logic. Without `MEMTRACE_API_URL` it works
    offline, serving each prompt's `default=`.
    """
    global _prompt_registry
    with _lock:
        if _prompt_registry is None:
            from memtrace.adapters.outbound.files.prompt_cache import FilePromptCache

            client = None
            if settings.api_url:
                from memtrace.adapters.outbound.http.prompt_client import HttpPromptClient

                client = HttpPromptClient(settings.api_url, settings.api_key, timeout=settings.prompt_timeout_seconds)
            _prompt_registry = PromptRegistry(
                client,
                usage=client,
                cache=FilePromptCache(settings.prompt_cache_dir) if settings.prompt_cache_dir else None,
                annotate=_annotate_current_span,
                environment=settings.environment,
                refresh_seconds=settings.prompt_refresh_seconds,
                usage_seconds=settings.prompt_usage_seconds,
                allow_override=settings.allow_prompt_override,
            )
        return _prompt_registry


def get_lesson_reader() -> LessonReader:
    """The active lessons of this process. Without `MEMTRACE_API_URL` or httpx it just returns none."""
    global _lesson_reader
    with _lock:
        if _lesson_reader is None:
            client = None
            if settings.api_url:
                try:
                    from memtrace.adapters.outbound.http.lesson_client import HttpLessonClient

                    client = HttpLessonClient(
                        settings.api_url, settings.api_key, timeout=settings.prompt_timeout_seconds
                    )
                except ImportError as exc:
                    logging.getLogger("memtrace").warning("[MemTrace] No lessons: %s", exc)
            _lesson_reader = LessonReader(
                client,
                environment=settings.environment,
                annotate=_annotate_current_span,
                override=lambda: current_override() if settings.allow_prompt_override else None,
            )
        return _lesson_reader


def flush(timeout_millis: int = 30000) -> bool:
    """Sends pending spans without closing the tracer."""
    return _service.flush(timeout_millis) if _service else True


def shutdown() -> None:
    """Flushes the buffer, closes the tracer (the OTel SDK also does this at interpreter exit) and stops following prompts."""
    global _service, _init_args, _prompt_registry, _lesson_reader
    with _lock:
        _lesson_reader = None
        if _prompt_registry is not None:
            _prompt_registry.shutdown()
            _prompt_registry = None
        if _service is not None:
            _service.shutdown()
            _service = None
            _init_args = {}
            _diagnostics.set_state("shutdown")


register_tracing(get_service, active_service)
