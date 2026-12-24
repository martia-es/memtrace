import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluation } from "../src/index.js";

const scenario = JSON.parse(readFileSync(new URL("../../conformance/eval/judges.json", import.meta.url), "utf8"));
const { judges } = evaluation;

describe("new judges", () => {
  it("matches the conformance scenarios", async () => {
    for (const c of scenario.cases) {
      const client = { model: "m", complete: async () => c.reply };
      const judge = new (judges as any)[c.judge]({ ...c.params, client });
      const args = { input: scenario.item.input, output: scenario.item.output, expectedOutput: scenario.item.expectedOutput, retrievedChunks: scenario.chunks };
      if (c.expectError) { await expect(judge.evaluate(args)).rejects.toThrow(); continue; }
      const result = await judge.evaluate(args);
      expect(Array.isArray(result) ? result[0] : result, JSON.stringify(c)).toEqual(c.expect);
    }
  });

  it("gives no context precision without chunks", async () => {
    const judge = new judges.ContextPrecision({ client: { complete: async () => "" } });
    expect(await judge.evaluate({ input: "q", output: "a", retrievedChunks: [] })).toEqual([]);
  });

  it("calls the configured OpenAI-compatible server", async () => {
    const seen: unknown[] = [];
    const client = new judges.OpenAIJudgeClient({
      model: "m", baseUrl: "http://local/v1",
      fetch: (async (url: string, init: RequestInit) => {
        seen.push(url, JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ model: "served", choices: [{ message: { content: "hi" } }] }));
      }) as unknown as typeof fetch,
    });
    expect(await client.complete({ system: "s", prompt: "p" })).toEqual({ text: "hi", model: "served" });
    expect(seen).toEqual(["http://local/v1/chat/completions", { model: "m", messages: [{ role: "system", content: "s" }, { role: "user", content: "p" }] }]);
  });
});
