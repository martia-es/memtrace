import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { afterEach, expect, it } from "vitest";
import { flush, initTracer, registerDocumentAdapter, shutdown, trace } from "../src/tracer.js";

afterEach(async () => { await shutdown(); delete process.env.MEMTRACE_CAPTURE_CONTENT; });

it("traces guardrail outcomes without capturing their arguments", async () => {
  process.env.MEMTRACE_CAPTURE_CONTENT = "true";
  const exporter = new InMemorySpanExporter();
  initTracer({ spanExporter: exporter });
  const check = trace((message: string) => message.length > 0, { name: "input_guardrail", type: "guardrail",
    result: (blocked) => ({ blocked, reason: "pii" }) });
  expect(check("private@example.com")).toBe(true);
  await flush();
  const spans = exporter.getFinishedSpans();
  expect(spans.find((s) => s.name === "guardrail.blocked")?.attributes["guardrail.check"]).toBe("pii");
  expect(JSON.stringify(spans.map((s) => s.attributes))).not.toContain("private@example.com");
});

it("records async retriever results with a registered adapter and keeps their identity", async () => {
  process.env.MEMTRACE_CAPTURE_CONTENT = "true";
  const exporter = new InMemorySpanExporter();
  initTracer({ spanExporter: exporter });
  class Doc { constructor(readonly content: string) {} }
  registerDocumentAdapter((v): v is Doc => v instanceof Doc, (v) => ({ text: v.content, id: "1" }));
  const docs = [new Doc("source text")];
  const search = trace(async () => docs, { name: "search", type: "retriever" });
  expect(await search()).toBe(docs);
  await flush();
  const span = exporter.getFinishedSpans().find((s) => s.name === "search")!;
  expect(span.attributes["memtrace.retriever.documents"]).toBe(1);
  expect(span.attributes["memtrace.retriever.chunks"]).toContain("source text");
});

it("leaves the function result intact if semantic extraction fails", () => {
  initTracer({ spanExporter: new InMemorySpanExporter() });
  const work = trace(() => 42, { result: () => { throw new Error("extractor failed"); } });
  expect(work()).toBe(42);
});
