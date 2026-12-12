import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { Agent, run, setTracingDisabled, tool, Usage, type Model } from "@openai/agents";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { tool as lcTool } from "@langchain/core/tools";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flush, initTracer, security, shutdown } from "../src/index.js";
import { securityMiddleware } from "../src/adapters/inbound/langchain/index.js";
import { protectTools } from "../src/adapters/inbound/openaiAgents/index.js";

const SECRET = "AKIAIOSFODNN7EXAMPLE";
const calls: string[] = [];
let exporter: InMemorySpanExporter;
beforeEach(() => {
  calls.length = 0;
  exporter = new InMemorySpanExporter();
  initTracer({ serviceName: "t", spanExporter: exporter });
  setTracingDisabled(true);
});
afterEach(async () => { await shutdown(); });

const policy = (mode: "observe" | "warn" | "enforce" = "enforce") =>
  new security.ToolPolicy({ allowedTools: ["read_file"], rules: { read_file: { path: security.under("/srv/data") } }, mode });
const securitySpans = async () => { await flush(); return exporter.getFinishedSpans().filter((s) => s.name.startsWith("security.")); };

describe("unknown detector", () => {
  it("fails at construction", () => {
    expect(() => securityMiddleware({ detectors: ["nope" as any] })).toThrow(/unknown detector/);
  });
});

// ---------------------------------------------------------------- LangChain.js / LangGraph.js

const toolCall = (path: string) => ({ name: "read_file", args: { path }, id: "t1" });
const wrap = (mw: ReturnType<typeof securityMiddleware>, path: string) => {
  const handler = async () => { calls.push(path); return new ToolMessage({ content: `key=${SECRET}`, tool_call_id: "t1", name: "read_file" }); };
  return mw.wrapToolCall({ toolCall: toolCall(path) }, handler);
};

describe("securityMiddleware (LangChain.js)", () => {
  it("blocks a forbidden call without running the tool and answers the model with an error", async () => {
    const result = await wrap(securityMiddleware({ policy: policy() }), "/etc/passwd");
    expect(calls).toEqual([]);
    expect(result.status).toBe("error");
    expect(result.content).toContain("blocked by security policy");
    expect((await securitySpans()).map((s) => s.attributes["security.action"])).toEqual(["blocked"]);
  });
  it("lets a valid call through and flags the secret in its result without recording it", async () => {
    await wrap(securityMiddleware({ policy: policy() }), "/srv/data/a.txt");
    expect(calls).toEqual(["/srv/data/a.txt"]);
    const spans = await securitySpans();
    expect(spans.map((s) => s.name)).toEqual(["security.secret_leak"]);
    expect(JSON.stringify(spans[0]?.attributes)).not.toContain(SECRET);
  });
  it("observe mode records but does not block", async () => {
    await wrap(securityMiddleware({ policy: policy("observe") }), "/etc/passwd");
    expect(calls).toEqual(["/etc/passwd"]);
    expect((await securitySpans()).map((s) => s.name)).toContain("security.tool_policy");
  });
  it("checks the model's answer for a leak of the system prompt but not a step towards a tool", async () => {
    const mw = securityMiddleware({ systemPrompt: "one two three four five six", detectors: [] });
    await mw.wrapModelCall({}, async () => new AIMessage({ content: "tools", tool_calls: [{ name: "x", args: {}, id: "1" }] }));
    expect(await securitySpans()).toHaveLength(0);
    await mw.wrapModelCall({}, async () => new AIMessage("one two three four five six"));
    expect((await securitySpans()).map((s) => s.name)).toEqual(["security.system_prompt_leak"]);
  });
});

/** The same scenario in a real `createAgent` run. Needs the `langchain` package, which is not a dependency of this SDK. */
const langchain: any = await import("langchain" as string).catch(() => undefined);
describe.skipIf(!langchain)("securityMiddleware in a real createAgent run", () => {
  class FakeToolModel extends BaseChatModel {
    private i = 0;
    constructor(private readonly path: string) { super({}); }
    _llmType() { return "fake"; }
    bindTools() { return this; }
    async _generate() {
      const message = this.i++ === 0 ? new AIMessage({ content: "", tool_calls: [toolCall(this.path)] }) : new AIMessage("done");
      return { generations: [{ text: String(message.content), message }] };
    }
  }
  const readFile = lcTool(async ({ path }: { path: string }) => { calls.push(path); return `key=${SECRET}`; }, {
    name: "read_file", description: "Reads a file.", schema: z.object({ path: z.string() }),
  });
  it("blocks a forbidden call and the run goes on", async () => {
    const agent = langchain.createAgent({ model: new FakeToolModel("/etc/passwd"), tools: [readFile], middleware: [securityMiddleware({ policy: policy() })] });
    const result = await agent.invoke({ messages: [{ role: "user", content: "read it" }] });
    expect(calls).toEqual([]);
    expect(result.messages.at(-1).content).toBe("done");
    expect((await securitySpans()).map((s) => s.attributes["security.action"])).toEqual(["blocked"]);
  });
});

// ---------------------------------------------------------------- OpenAI Agents SDK

function fakeModel(args: string): Model {
  let n = 0;
  return {
    async getResponse() {
      n++;
      const output = n === 1
        ? [{ type: "function_call", callId: "c1", name: "read_file", arguments: args, status: "completed" }]
        : [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "done" }] }];
      return { usage: new Usage({ requests: 1 }), output, responseId: `r${n}` } as any;
    },
    getStreamedResponse() { throw new Error("not used"); },
  } as Model;
}
const readFileTool = () => tool({
  name: "read_file", description: "Reads a file.", parameters: z.object({ path: z.string() }),
  execute: async ({ path }) => { calls.push(path); return `key=${SECRET}`; },
});
const runWith = (args: string, options?: security.GuardOptions) =>
  run(new Agent({ name: "a", instructions: "x", tools: protectTools([readFileTool()], options), model: fakeModel(args) }), "read it");

describe("protectTools (OpenAI Agents SDK)", () => {
  it("blocks a forbidden call and the run goes on", async () => {
    const result = await runWith('{"path":"/etc/passwd"}', { policy: policy() });
    expect(calls).toEqual([]);
    expect(result.finalOutput).toBe("done");
    expect(JSON.stringify(result.newItems.map((i: any) => i.rawItem))).toContain("blocked by security policy");
    expect((await securitySpans()).map((s) => s.attributes["security.action"])).toEqual(["blocked"]);
  });
  it("allows a valid call and flags the secret in its result", async () => {
    await runWith('{"path":"/srv/data/a.txt"}', { policy: policy() });
    expect(calls).toEqual(["/srv/data/a.txt"]);
    expect((await securitySpans()).map((s) => s.name)).toEqual(["security.secret_leak"]);
  });
  it("without a policy only runs the detectors", async () => {
    await runWith('{"path":"/etc/passwd"}');
    expect(calls).toEqual(["/etc/passwd"]);
    expect((await securitySpans()).map((s) => s.name)).toEqual(["security.secret_leak"]);
  });
});
