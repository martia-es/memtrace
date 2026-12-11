from opentelemetry.sdk.trace.export import SpanExporter, SpanExportResult
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

import memtrace


class FailingExporter(SpanExporter):
    def export(self, spans):
        return SpanExportResult.FAILURE

    def shutdown(self):
        pass


def test_diagnostics_follow_export_failure_recovery_and_shutdown(monkeypatch):
    memtrace.shutdown()
    monkeypatch.setenv("MEMTRACE_ENABLED", "true")
    memtrace.init_tracer(span_exporter=FailingExporter())
    assert memtrace.tracing_status()["state"] == "active"
    with memtrace.trace_step_context("test"):
        pass
    assert memtrace.tracing_status() == {
        "state": "active",
        "export_successes": 0,
        "export_failures": 1,
        "last_error": "export_failed",
    }
    memtrace.shutdown()
    assert memtrace.tracing_status()["state"] == "shutdown"
    memtrace.init_tracer(span_exporter=InMemorySpanExporter())
    with memtrace.trace_step_context("test"):
        pass
    assert memtrace.tracing_status() == {
        "state": "active",
        "export_successes": 1,
        "export_failures": 0,
        "last_error": None,
    }
    memtrace.shutdown()


def test_diagnostics_distinguish_disabled_and_initialization_failure(monkeypatch):
    memtrace.shutdown()
    monkeypatch.setenv("MEMTRACE_ENABLED", "false")
    memtrace.init_tracer()
    assert memtrace.tracing_status()["state"] == "disabled"
    memtrace.shutdown()
    monkeypatch.setenv("MEMTRACE_ENABLED", "true")
    memtrace.init_tracer(protocol="invalid")
    status = memtrace.tracing_status()
    assert status["state"] == "initialization_error"
    assert status["last_error"] == "initialization_failed"
    memtrace.shutdown()
