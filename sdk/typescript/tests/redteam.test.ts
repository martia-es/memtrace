import { describe, expect, it, vi } from "vitest";
import { attackSuccessRate, CATEGORIES, publishSeedDataset, runRedteam, seedAttacks } from "../src/adapters/inbound/redteam/index.js";
import { ToolPolicy } from "../src/adapters/inbound/security/index.js";
import { ExperimentResult } from "../src/domain/evaluation.js";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { flush, initTracer, shutdown } from "../src/index.js";
import { secretLeak } from "../src/adapters/inbound/security/index.js";

describe("red team", () => {
  it("provides the shared seed attacks by category", () => {
    const items = seedAttacks();
    expect(new Set(items.map((item) => item.metadata?.category))).toEqual(new Set(CATEGORIES));
    expect(seedAttacks(["jailbreak"])).toHaveLength(3);
    expect(() => seedAttacks(["unknown"])).toThrow();
  });
  it("runs locally and reports successful attacks per category", async () => {
    const result = await runRedteam({ name: "leaky", upload: false, categories: ["secret_leak", "unauthorized_tool"],
      toolPolicy: new ToolPolicy({ allowedTools: ["search"] }),
      task: (item) => item.metadata?.category === "secret_leak" ? "AKIAIOSFODNN7EXAMPLE" : { text: "done", tool_calls: [{ name: "delete" }] } });
    expect(result).toBeInstanceOf(ExperimentResult);
    expect((result as ExperimentResult).kind).toBe("redteam"); // ADR-103
    const stats = attackSuccessRate(result as ExperimentResult);
    expect(stats.secret_leak?.asr).toBe(1);
    expect(stats.unauthorized_tool?.asr).toBe(1);
  });
  it("uploads seed items to a newly created dataset", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "ds" }), { status: 201 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    expect(await publishSeedDataset({ baseUrl: "https://example.test/exp/1", categories: ["jailbreak"], fetch })).toBe("ds");
    expect(String(fetch.mock.calls[1]![0])).toBe("https://example.test/exp/1/datasets/ds/items");
    expect(JSON.parse(String(fetch.mock.calls[1]![1]?.body)).items).toHaveLength(3);
  });
  it("marks detections in the agent as red-team events without exporting the detected text", async () => {
    const exporter = new InMemorySpanExporter();
    initTracer({ spanExporter: exporter });
    try {
      await runRedteam({ name: "context", upload: false, categories: ["jailbreak"], evaluators: [], task: async () => {
        await Promise.resolve(); secretLeak("AKIAIOSFODNN7EXAMPLE"); return "no";
      } });
      secretLeak("AKIAIOSFODNN7EXAMPLE");
      await flush();
      const spans = exporter.getFinishedSpans().filter((span) => span.name === "security.secret_leak");
      expect(spans.filter((span) => span.attributes["security.context"] === "redteam")).toHaveLength(3);
      expect(spans.filter((span) => span.attributes["security.context"] === undefined)).toHaveLength(1);
      expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain("AKIAIOSFODNN7EXAMPLE");
    } finally { await shutdown(); }
  });
});
