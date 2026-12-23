/** Composition root: the only place that wires the tracing adapters to the ports. */
import { instrumentA2aClient } from "./adapters/inbound/a2a/client.js";
import { otelSpanPort, type OtelOptions } from "./adapters/outbound/otel/tracing/factory.js";
import { settings } from "./application/settings.js";
import { TracingService } from "./application/tracing/service.js";
import { DEFAULT_SENSITIVE_KEYS, Redactor } from "./domain/redaction.js";
import { CapturePolicy } from "./domain/serialization.js";
import type { TracingStatus } from "./domain/tracing.js";
import { registerTracing } from "./ports/inbound/tracing.js";
import type { PiiRedactor } from "./ports/outbound/redaction.js";

export interface InitOptions extends OtelOptions {
  /** Hook for personal data with no recognizable shape; runs on every exported span after the built-in masking. */
  redact?: PiiRedactor;
}

const tracing = new TracingService();
registerTracing(tracing);

/** Initializes MemTrace. Idempotent and never throws: a second call returns without changing anything. */
export function initTracer(options: InitOptions = {}): void {
  void instrumentA2aClient();
  tracing.start((diagnostics) => {
    const { redact } = options;
    if (redact !== undefined && typeof redact.redact !== "function") throw new TypeError("redact must be a PiiRedactor (see pii.TextRedactor)");
    const keys = [...new Set([...settings.redactKeys, ...DEFAULT_SENSITIVE_KEYS])];
    const redactor = new Redactor(keys, redact && ((value) => redact.redact(value)));
    return {
      spans: otelSpanPort(options, redactor, diagnostics),
      capture: new CapturePolicy(settings.captureContent, settings.maxContentLength, keys),
      diagnostics,
    };
  });
}

/** Whether `initTracer` has run and tracing is on. */
export function isTracing(): boolean { return tracing.isTracing(); }

/** Local lifecycle and export-batch diagnostics; never starts tracing. */
export function tracingStatus(): TracingStatus { return tracing.status(); }

/** Sends what is pending and keeps tracing. */
export function flush(): Promise<void> { return tracing.flush(); }

/** Flushes and stops tracing; `initTracer` can be called again afterwards. */
export function shutdown(): Promise<void> { return tracing.shutdown(); }

/** Runs `hook` once, the next time `shutdown()` is called. */
export function onShutdown(hook: () => void | Promise<void>): void { tracing.onShutdown(hook); }
