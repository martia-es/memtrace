import { InMemorySpanExporter, type ReadableSpan, type SpanExporter } from "@opentelemetry/sdk-trace-base";
import type { ExportResult } from "@opentelemetry/core";
import { afterEach, expect, it, vi } from "vitest";
import { flush, initTracer, shutdown, tracingStatus, withStep } from "../src/index.js";
import { settings } from "../src/application/settings.js";

afterEach(async () => { await shutdown(); delete process.env.MEMTRACE_ENABLED; });

it("reports failed batches, shutdown and a clean state on reinitialization", async () => {
  const failing: SpanExporter = {
    export(_spans: ReadableSpan[], callback: (result: ExportResult) => void) { callback({ code: 1 }); },
    shutdown: async () => {},
  };
  initTracer({ spanExporter: failing });
  withStep("fail", "chain", () => {});
  await flush();
  expect(tracingStatus()).toEqual({ state: "active", exportSuccesses: 0, exportFailures: 1, lastError: "export_failed" });
  await shutdown();
  expect(tracingStatus().state).toBe("shutdown");
  initTracer({ spanExporter: new InMemorySpanExporter() });
  withStep("ok", "chain", () => {});
  await flush();
  expect(tracingStatus()).toEqual({ state: "active", exportSuccesses: 1, exportFailures: 0 });
});

it("distinguishes disabled tracing and initialization failure", () => {
  process.env.MEMTRACE_ENABLED = "false";
  initTracer();
  expect(tracingStatus().state).toBe("disabled");
  process.env.MEMTRACE_ENABLED = "true";
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const serviceName = vi.spyOn(settings, "serviceName", "get").mockImplementation(() => { throw new Error("secret"); });
  try {
    initTracer();
    expect(tracingStatus()).toMatchObject({ state: "initialization_error", lastError: "initialization_failed" });
  } finally {
    warn.mockRestore();
    serviceName.mockRestore();
  }
});

it("records a thrown exporter error without exposing its contents", async () => {
  initTracer({ spanExporter: { export() { throw new Error("secret"); }, shutdown: async () => {} } });
  withStep("fail", "chain", () => {});
  await flush();
  expect(tracingStatus()).toMatchObject({ exportFailures: 1, lastError: "export_exception" });
});
