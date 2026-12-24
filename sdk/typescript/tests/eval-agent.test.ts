import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { evaluation, initTracer, shutdown, traceLlmCall, traceStep, withStep } from "../src/index.js";
import { MemTraceCallbackHandler } from "../src/adapters/inbound/langchain/index.js";

const scenario = JSON.parse(readFileSync(new URL("../../conformance/eval/agent.json", import.meta.url), "utf8"));

const build = (name: string, params: any) =>
  ({
    toolCalls: () => evaluation.toolCalls(params),
    noToolLoops: () => evaluation.noToolLoops(params),
    noToolErrors: () => evaluation.noToolErrors,
    maxSteps: () => evaluation.maxSteps(params.limit),
    maxLatency: () => evaluation.maxLatency(params),
    maxTokens: () => evaluation.maxTokens(params.limit),
  })[name]!();

async function capture(task: (item: any) => unknown, inputs: string[]) {
  const seen = new Map<string, any>();
  const spy = evaluation.evaluator("spy", ({ input, trajectory }) => { seen.set(String(input), trajectory); return []; });
  await evaluation.runExperiment({ data: inputs.map((input) => ({ input })), task, evaluators: [spy], name: "t", sink: null });
  return seen;
}

describe("agent evaluators", () => {
  afterEach(() => shutdown());

  it("matches the conformance scenarios", async () => {
    for (const c of scenario.cases) {
      const run = async () => build(c.evaluator, c.params)({
        input: "q", output: "a", retrievedChunks: [],
        metadata: c.expectedTools ? { expected_tools: c.expectedTools } : undefined,
        trajectory: { durationSeconds: c.duration, steps: c.steps ?? undefined },
      });
      if (c.expectError) { await expect(run()).rejects.toThrow("not captured"); continue; }
      const result = await run();
      expect((Array.isArray(result) ? result : [result]).map((s) => s.value), JSON.stringify(c)).toEqual(c.expect);
    }
  });

  it("collects traced tools, LLM calls and errors, without mixing parallel items", async () => {
    initTracer({ spanExporter: new InMemorySpanExporter() });
    const getWeather = traceStep((args: { city: string }) => `sunny in ${args.city}`, { name: "get_weather", stepType: "tool" });
    const broken = traceStep(() => { throw new Error("boom"); }, { name: "broken", stepType: "tool" });
    const cities = ["a", "b", "c", "d", "e", "f"];
    const seen = await capture(async (item) => {
      getWeather({ city: String(item.input) });
      await new Promise((r) => setTimeout(r, 5));
      withStep("llm", "llm", () => traceLlmCall("openai", "gpt-4", { inputTokens: 7, outputTokens: 3 }));
      try { broken(); } catch { /* the agent recovers */ }
      return "ok";
    }, cities);
    for (const city of cities) {
      const steps = seen.get(city).steps;
      expect(steps.map((s: any) => `${s.kind}:${s.name}`)).toEqual(["tool:get_weather", "llm:gpt-4", "tool:broken"]);
      expect(steps[0].arguments).toEqual({ city });
      expect([steps[1].tokens, steps[2].failed]).toEqual([10, true]);
    }
  });

  it("collects LangChain tools", async () => {
    initTracer({ spanExporter: new InMemorySpanExporter() });
    const add = tool(async ({ a, b }) => String(a + b), { name: "add", description: "Adds", schema: z.object({ a: z.number(), b: z.number() }) });
    const seen = await capture(() => add.invoke({ a: 1, b: 2 }, { callbacks: [new MemTraceCallbackHandler()] }), ["x"]);
    expect(seen.get("x").steps).toMatchObject([{ kind: "tool", name: "add", arguments: { a: 1, b: 2 } }]);
  });

  it("scores only latency without a tracer", async () => {
    const result = await evaluation.runExperiment({
      data: [{ input: "q" }], task: () => "a", name: "t", sink: null,
      evaluators: [evaluation.noToolErrors, evaluation.maxLatency({ seconds: 60 })],
    });
    expect(result.items[0]!.scores.map((s) => s.name)).toEqual(["max_latency"]);
  });
});
