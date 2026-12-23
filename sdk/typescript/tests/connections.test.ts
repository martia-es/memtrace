import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { tool } from "@langchain/core/tools";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { patchA2aClient } from "../src/adapters/inbound/a2a/client.js";
import { MemTraceCallbackHandler } from "../src/adapters/inbound/langchain/callback.js";
import { patchMcpClient } from "../src/adapters/inbound/langchain/mcp.js";
import { MemTraceTracingProcessor } from "../src/adapters/inbound/openaiAgents/processor.js";
import { flush, initTracer, shutdown } from "../src/index.js";

const SERVER = "memtrace.mcp_server";
const PEER = "memtrace.peer_agent";
let exporter: InMemorySpanExporter;
const span = async (name: string) => {
  await flush();
  return exporter.getFinishedSpans().find((s) => s.name === name)!;
};

beforeEach(() => {
  exporter = new InMemorySpanExporter();
  initTracer({ serviceName: "t", spanExporter: exporter });
});
afterEach(async () => { await shutdown(); });

describe("connections", () => {
  it("keeps the MCP server of a tool loaded by the adapter, and not on a local one", async () => {
    const make = (name: string) => tool(async () => "ok", { name, description: "d", schema: z.object({}) });
    class Adapter { async _loadToolsForServer(_server: string) { return [make("forecast")]; } }
    patchMcpClient(Adapter.prototype);
    const [remote] = await new Adapter()._loadToolsForServer("weather-mcp");
    const config = { callbacks: [new MemTraceCallbackHandler()] };
    await remote!.invoke({}, config);
    await make("local_time").invoke({}, config);

    expect((await span("forecast")).attributes[SERVER]).toBe("weather-mcp");
    expect((await span("local_time")).attributes[SERVER]).toBeUndefined();
  });

  it("names a sub-agent and not the root agent", async () => {
    const handler = new MemTraceCallbackHandler();
    handler.handleChainStart({}, {}, "1", undefined, undefined, { lc_agent_name: "support" }, undefined, "support");
    handler.handleChainStart({}, {}, "2", "1", undefined, { lc_agent_name: "billing" }, undefined, "billing");
    handler.handleChainEnd({}, "2");
    handler.handleChainEnd({}, "1");

    expect((await span("billing")).attributes[PEER]).toBe("billing");
    expect((await span("support")).attributes[PEER]).toBeUndefined();
  });

  it("traces an A2A message, streamed or not, named from the agent card", async () => {
    class Client {
      agentCard = { name: "billing-remote" };
      async sendMessage() { return "ok"; }
      async *sendMessageStream() { yield 1; yield 2; }
    }
    patchA2aClient(Client.prototype);
    expect(await new Client().sendMessage()).toBe("ok");
    const events: number[] = [];
    for await (const event of new Client().sendMessageStream()) events.push(event);
    await flush();

    expect(events).toEqual([1, 2]);
    expect(exporter.getFinishedSpans().map((s) => s.attributes[PEER])).toEqual(["billing-remote", "billing-remote"]);
  });

  it("names OpenAI agents used as tools and handoffs", async () => {
    const processor = new MemTraceTracingProcessor();
    const make = (spanId: string, parentId: string | null, spanData: any) => ({ traceId: "t", spanId, parentId, spanData, error: null }) as any;
    const root = make("a", null, { type: "agent", name: "support" });
    const call = make("b", "a", { type: "function", name: "ask_billing", input: "", output: "" });
    const sub = make("c", "b", { type: "agent", name: "billing" });
    const handoff = make("d", "a", { type: "handoff", from_agent: "support", to_agent: "refunds" });
    for (const s of [root, call, sub]) await processor.onSpanStart(s);
    for (const s of [sub, call]) await processor.onSpanEnd(s);
    await processor.onSpanStart(handoff);
    await processor.onSpanEnd(handoff);
    await processor.onSpanEnd(root);

    expect((await span("billing")).attributes[PEER]).toBe("billing");
    expect((await span("handoff: support -> refunds")).attributes[PEER]).toBe("refunds");
    expect((await span("support")).attributes[PEER]).toBeUndefined();
  });
});
