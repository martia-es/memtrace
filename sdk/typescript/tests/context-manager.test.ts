import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { BasicTracerProvider, InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { expect, it } from "vitest";
import { initTracer, shutdown, withStep } from "../src/index.js";

it("keeps an existing context manager through initialization and shutdown", async () => {
  const manager = new AsyncLocalStorageContextManager().enable();
  expect(context.setGlobalContextManager(manager)).toBe(true);
  const provider = new BasicTracerProvider();
  const external = provider.getTracer("external").startSpan("parent");
  const exporter = new InMemorySpanExporter();
  try {
    initTracer({ spanExporter: exporter });
    await context.with(trace.setSpan(context.active(), external), async () => {
      await Promise.resolve();
      withStep("step", "chain", () => expect(trace.getActiveSpan()?.spanContext().traceId).toBe(external.spanContext().traceId));
    });
    await shutdown();
    expect(context.with(trace.setSpan(context.active(), external), () => trace.getActiveSpan())).toBe(external);
  } finally {
    external.end();
    await shutdown();
    await provider.shutdown();
    context.disable();
  }
});
