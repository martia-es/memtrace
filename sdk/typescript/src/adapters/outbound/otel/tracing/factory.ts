/** Builds the tracer provider of MemTrace: resource, session tagging, masking and export. */
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BasicTracerProvider, BatchSpanProcessor, SimpleSpanProcessor, type SpanExporter } from "@opentelemetry/sdk-trace-base";
import { resolveRevision, settings } from "../../../../application/settings.js";
import type { TracingDiagnostics } from "../../../../application/tracing/diagnostics.js";
import type { Redactor } from "../../../../domain/redaction.js";
import type { SpanPort } from "../../../../ports/outbound/tracing.js";
import { otlpExporter } from "../exporters/exporterFactory.js";
import { SanitizingSpanExporter } from "../exporters/sanitizingExporter.js";
import { SessionSpanProcessor } from "../processors/sessionProcessor.js";
import { TrajectorySpanProcessor } from "../processors/trajectoryProcessor.js";
import { OtelSpanPort } from "./spanAdapter.js";

export interface OtelOptions {
  serviceName?: string;
  endpoint?: string;
  headers?: Record<string, string>;
  spanExporter?: SpanExporter;
}

function resourceAttributes(serviceName: string): Record<string, string> {
  const attrs: Record<string, string> = { "service.name": serviceName };
  if (settings.serviceVersion) attrs["service.version"] = settings.serviceVersion;
  const { sha, dirty } = resolveRevision();
  if (sha) {
    attrs["vcs.repository.ref.revision"] = sha;
    if (dirty !== undefined) attrs["memtrace.revision.dirty"] = dirty ? "true" : "false";
  }
  if (settings.environment) attrs["deployment.environment.name"] = settings.environment;
  return attrs;
}

export function otelSpanPort(options: OtelOptions, redactor: Redactor, diagnostics: TracingDiagnostics): SpanPort {
  // Keep an application's existing manager; install a Node manager only when none is registered.
  const manager = new AsyncLocalStorageContextManager().enable();
  if (!context.setGlobalContextManager(manager)) manager.disable();
  const sanitizing = new SanitizingSpanExporter(options.spanExporter ?? otlpExporter(options.endpoint, options.headers), redactor, diagnostics);
  const processor = options.spanExporter
    ? new SimpleSpanProcessor(sanitizing)
    : new BatchSpanProcessor(sanitizing, {
        maxQueueSize: settings.batchMaxQueueSize,
        scheduledDelayMillis: settings.batchScheduleDelayMs,
        maxExportBatchSize: settings.batchMaxExportSize,
        exportTimeoutMillis: settings.exportTimeoutMs,
      });
  return new OtelSpanPort(new BasicTracerProvider({
    resource: resourceFromAttributes(resourceAttributes(options.serviceName ?? settings.serviceName)),
    spanProcessors: [new SessionSpanProcessor(), new TrajectorySpanProcessor(), processor],
  }));
}
