import { expect, it, vi } from "vitest";
import { AnthropicJudgeClient } from "../src/adapters/outbound/llm/anthropicClient.js";

it("sends judge input to Anthropic and returns the actual model and text blocks", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(JSON.stringify({ model: "snapshot", content: [
    { type: "text", text: "one" }, { type: "tool_use" }, { type: "text", text: "two" },
  ] }), { status: 200 }));
  const client = new AnthropicJudgeClient({ apiKey: "test-key", fetch });
  expect(await client.complete({ system: "system", prompt: "question", model: "chosen" })).toEqual({ text: "onetwo", model: "snapshot" });
  expect(fetch.mock.calls[0]![1]?.headers).toMatchObject({ "x-api-key": "test-key" });
  expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toMatchObject({ model: "chosen", max_tokens: 1024 });
});
