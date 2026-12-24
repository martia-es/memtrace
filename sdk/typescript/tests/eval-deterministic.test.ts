import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluation } from "../src/index.js";

const scenario = JSON.parse(readFileSync(new URL("../../conformance/eval/deterministic.json", import.meta.url), "utf8"));

const build = (name: string, params: any = {}) =>
  ({
    isJson: () => evaluation.isJson,
    jsonSchema: () => evaluation.jsonSchema(params.schema),
    regexMatch: () => evaluation.regexMatch(params.pattern),
    numericClose: () => evaluation.numericClose(params),
    similarity: () => evaluation.similarity({ client: { embed: async () => params.vectors } }),
  })[name]!();

describe("deterministic evaluators", () => {
  it("matches the conformance scenarios", async () => {
    for (const c of scenario.cases) {
      const result = await build(c.evaluator, c.params)({ input: "q", output: c.output, expectedOutput: c.expectedOutput, retrievedChunks: [] });
      const scores = Array.isArray(result) ? result : [result];
      expect(scores.map((s) => s.value), JSON.stringify(c)).toEqual(c.expect);
    }
  });

  it("rejects a negative tolerance", () => {
    expect(() => evaluation.numericClose({ tolerance: -1 })).toThrow(RangeError);
  });

  it("calls the configured OpenAI-compatible server and orders the vectors", async () => {
    const seen: unknown[] = [];
    const client = new evaluation.OpenAIEmbeddingClient({
      baseUrl: "http://local/v1/", model: "m",
      fetch: (async (url: string, init: RequestInit) => {
        seen.push(url, JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }] }));
      }) as unknown as typeof fetch,
    });
    expect(await client.embed({ texts: ["a", "b"] })).toEqual([[1], [2]]);
    expect(seen).toEqual(["http://local/v1/embeddings", { model: "m", input: ["a", "b"] }]);
  });
});
