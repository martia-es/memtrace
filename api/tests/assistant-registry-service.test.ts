import type { ConnectionSpans } from "@/domain/assistant-registry";
import { describe, expect, it, vi } from "vitest";
import { AssistantRegistryService } from "@/application/assistant-registry-service";
import type { AssistantRegistryRepository } from "@/application/ports/assistant-registry-repository";
import type { ChatCallResult, ChatClient } from "@/application/ports/chat-client";
import type { AssistantCard, Connection, Deployment } from "@/domain/assistant-registry";
import { AssistantForbiddenError, AssistantInvariantError, AssistantNotFoundError, AssistantUpstreamError, ValidationError } from "@/domain/errors";

const NOW = new Date("2026-10-05T12:00:00Z");
const connection = (o: Partial<Connection>): Connection => ({
  id: "c1", experimentId: "e1", kind: "tool", name: "get_forecast", via: null, peerExperimentId: null, declared: true, status: "approved",
  firstSeenAt: null, lastSeenAt: null, decidedBy: null, decidedAt: null, note: null, ...o,
});

function build(repo: Partial<Record<keyof AssistantRegistryRepository, unknown>>, usage: Array<{ tool: string; calls: number; errors: number; mcpServer?: string | null }> = [], spans: ConnectionSpans[] = []) {
  const toolUsage = vi.fn(async () => usage);
  const connectionSpans = vi.fn(async () => spans);
  return { service: new AssistantRegistryService(repo as unknown as AssistantRegistryRepository, { toolUsage, connectionSpans }, () => NOW), toolUsage, connectionSpans };
}

describe("AssistantRegistryService (ADR-053)", () => {
  it("adds 7-day usage to tool and MCP server connections, with zeros for those not seen", async () => {
    const { service, toolUsage } = build(
      { listConnections: async () => [connection({ name: "get_forecast" }), connection({ id: "c2", name: "get_alerts" }), connection({ id: "c3", kind: "mcp_server", name: "weather-mcp" })] },
      [{ tool: "get_forecast", calls: 120, errors: 3 }],
    );
    const items = await service.listConnections("e1", "weather-assistant");
    expect(items.map((c) => c.usage)).toEqual([{ calls: 120, errors: 3 }, { calls: 0, errors: 0 }, { calls: 0, errors: 0 }]);
    const [, from, to] = toolUsage.mock.calls[0] as unknown as [string, Date, Date];
    expect(to).toEqual(NOW);
    expect(NOW.getTime() - from.getTime()).toBe(7 * 86_400_000);
  });

  it("counts usage in the requested range instead of the default 7 days", async () => {
    const { service, toolUsage } = build({ listConnections: async () => [connection({})] }, [{ tool: "get_forecast", calls: 9, errors: 0 }]);
    const from = new Date("2026-09-05T00:00:00Z");
    const to = new Date("2026-09-20T00:00:00Z");
    await service.listConnections("e1", "weather-assistant", { from, to });
    expect(toolUsage.mock.calls[0]).toEqual([{ experimentId: "e1", serviceName: "weather-assistant" }, from, to]);
    await expect(service.listConnections("e1", "weather-assistant", { from: to, to: from })).rejects.toBeInstanceOf(ValidationError);
  });

  const at = (day: number) => new Date(Date.UTC(2026, 9, day));
  const group = (over: Partial<ConnectionSpans>): ConnectionSpans => ({ tool: null, mcpServer: null, peerAgent: null, calls: 1, errors: 0, firstSeenAt: at(1), lastSeenAt: at(1), ...over });

  it("syncs tools, MCP servers and peer agents with the time of their spans", async () => {
    const recordObservedConnections = vi.fn(async () => {});
    const { service } = build({ getCard: async () => ({}) as AssistantCard, recordObservedConnections }, [], [
      group({ tool: "get_forecast", mcpServer: "weather-mcp", firstSeenAt: at(2), lastSeenAt: at(3) }),
      group({ tool: "get_alerts", mcpServer: "weather-mcp", firstSeenAt: at(1), lastSeenAt: at(2) }),
      group({ tool: "ask_billing", peerAgent: "billing" }),
      group({ peerAgent: "billing", firstSeenAt: at(4), lastSeenAt: at(4) }),
    ]);

    expect(await service.syncObservedConnections("e1", "svc")).toEqual({ observed: 5 });
    expect(recordObservedConnections).toHaveBeenCalledWith("e1", [
      { kind: "mcp_server", name: "weather-mcp", firstSeenAt: at(1), lastSeenAt: at(3), calls: expect.any(Number) },
      { kind: "tool", name: "get_forecast", via: "weather-mcp", firstSeenAt: at(2), lastSeenAt: at(3), calls: expect.any(Number) },
      { kind: "tool", name: "get_alerts", via: "weather-mcp", firstSeenAt: at(1), lastSeenAt: at(2), calls: expect.any(Number) },
      { kind: "tool", name: "ask_billing", firstSeenAt: at(1), lastSeenAt: at(1), calls: expect.any(Number) },
      { kind: "agent", name: "billing", firstSeenAt: at(1), lastSeenAt: at(4), calls: expect.any(Number) },
    ]);
  });

  it("adds calls and errors to agent connections", async () => {
    const { service } = build({ listConnections: async () => [connection({ kind: "agent", name: "billing" })] }, [], [
      group({ peerAgent: "billing", calls: 3, errors: 1 }),
      group({ tool: "ask_billing", peerAgent: "billing", calls: 2 }),
    ]);
    expect((await service.listConnections("e1", "svc"))[0]!.usage).toEqual({ calls: 5, errors: 1 });
  });

  it("sums the calls of an MCP server's tools and counts an agent with no calls as zero", async () => {
    const { service } = build(
      { listConnections: async () => [connection({ id: "c1", kind: "mcp_server", name: "weather-mcp" }), connection({ id: "c2", kind: "mcp_server", name: "idle-mcp" }), connection({ id: "c3", kind: "agent", name: "peer" })] },
      [
        { tool: "get_forecast", calls: 10, errors: 1, mcpServer: "weather-mcp" },
        { tool: "get_alerts", calls: 5, errors: 0, mcpServer: "weather-mcp" },
        { tool: "local_tool", calls: 99, errors: 9, mcpServer: null },
      ],
    );
    const items = await service.listConnections("e1", "svc");
    expect(items.map((c) => c.usage)).toEqual([{ calls: 15, errors: 1 }, { calls: 0, errors: 0 }, { calls: 0, errors: 0 }]);
  });

  it("refuses to sync or declare for an experiment that does not exist", async () => {
    const { service } = build({ getCard: async () => null });
    await expect(service.syncObservedConnections("e1", "svc")).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(service.declareConnection("e1", { kind: "tool", name: "t" })).rejects.toBeInstanceOf(AssistantNotFoundError);
  });

  it("validates before touching the repository", async () => {
    const createDeployment = vi.fn();
    const { service } = build({ getCard: async () => ({}) as AssistantCard, createDeployment });
    const base = { environmentKey: "pro", healthUrl: null, version: null, authMethod: "none" as const, authProvider: null, authAudience: null, healthCheckEnabled: true, healthIntervalSeconds: null, deployRef: null };
    await expect(service.createDeployment("e1", { ...base, apiUrl: "file:///etc/passwd" })).rejects.toBeInstanceOf(ValidationError);
    expect(createDeployment).not.toHaveBeenCalled();
    await expect(service.addGrant("e1", "d1", { subjectType: "group" }, "u1")).rejects.toBeInstanceOf(ValidationError);
  });

  it("does not let an assistant be its own peer agent", async () => {
    const { service } = build({ getCard: async () => ({}) as AssistantCard });
    await expect(service.declareConnection("e1", { kind: "agent", name: "self", peerExperimentId: "e1" })).rejects.toBeInstanceOf(AssistantInvariantError);
  });

  it("turns a missing deployment, grant or connection into not-found", async () => {
    const { service } = build({
      updateDeployment: async () => null, deleteDeployment: async () => false, listGrants: async () => null,
      removeGrant: async () => false, decideConnection: async () => null, listHealthChecks: async () => null,
    });
    await expect(service.updateDeployment("e1", "d1", {})).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(service.deleteDeployment("e1", "d1")).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(service.listGrants("e1", "d1")).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(service.removeGrant("e1", "d1", "g1")).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(service.decideConnection("e1", "c1", "approved", "u1", null)).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(service.healthHistory("e1", "d1", 24, 10)).rejects.toBeInstanceOf(AssistantNotFoundError);
  });

  it("prunes the health history older than 30 days", async () => {
    const pruneHealthChecks = vi.fn(async () => 7);
    const { service } = build({ pruneHealthChecks });
    expect(await service.pruneHealthHistory()).toBe(7);
    expect(pruneHealthChecks).toHaveBeenCalledWith(new Date("2026-09-05T12:00:00Z"));
  });
});

describe("AssistantRegistryService.chat (ADR-055)", () => {
  const chatConfig = { path: "/api/chat", requestField: "message", responseField: "reply", sessionField: "session_id", traceIdField: null };
  const card = (chat: AssistantCard["chat"] = chatConfig) => ({ chat }) as AssistantCard;
  const deployment = (o: Partial<Deployment> = {}) => ({ apiUrl: "https://pro.example.com/", authMethod: "none", ...o }) as Deployment;
  const ok = (body: unknown, httpStatus = 200): ChatCallResult => ({ httpStatus, body, latencyMs: 42, error: null });
  const clientReturning = (result: ChatCallResult) => {
    const send = vi.fn(async () => result);
    return { client: { send } as ChatClient, send };
  };
  const input = { message: " hola ", sessionId: "s1" };

  it("calls the deployment host plus the agent's path with the agent's own field names", async () => {
    const { service } = build({ getCard: async () => card(), getDeployment: async () => deployment() });
    const { client, send } = clientReturning(ok({ reply: "Sunny", session_id: "s2" }));
    expect(await service.chat("e1", "d1", input, client)).toEqual({ reply: "Sunny", sessionId: "s2", traceId: null, latencyMs: 42 });
    expect(send).toHaveBeenCalledWith("https://pro.example.com/api/chat", { message: "hola", session_id: "s1" });
  });

  it("reads a dotted response path and keeps the session when the agent has none", async () => {
    const { service } = build({ getCard: async () => card({ ...chatConfig, responseField: "data.answer", sessionField: null }), getDeployment: async () => deployment() });
    const { client, send } = clientReturning(ok({ data: { answer: "Rain" } }));
    expect(await service.chat("e1", "d1", input, client)).toMatchObject({ reply: "Rain", sessionId: "s1" });
    expect(send).toHaveBeenCalledWith(expect.any(String), { message: "hola" });
  });

  it("returns the trace id of the answer when the agent declares where it comes", async () => {
    const trace = "0af7651916cd43dd8448eb211c80319c";
    const { service } = build({ getCard: async () => card({ ...chatConfig, traceIdField: "meta.trace_id" }), getDeployment: async () => deployment() });
    expect(await service.chat("e1", "d1", input, clientReturning(ok({ reply: "Sunny", meta: { trace_id: trace.toUpperCase() } })).client)).toMatchObject({ traceId: trace });
    // un valor que no es un id de traza no sirve para enlazar el voto
    expect(await service.chat("e1", "d1", input, clientReturning(ok({ reply: "Sunny", meta: { trace_id: "nope" } })).client)).toMatchObject({ traceId: null });
  });

  it("refuses when there is no chat endpoint, the deployment needs auth, or the message is empty", async () => {
    const { client, send } = clientReturning(ok({ reply: "x" }));
    await expect(build({ getCard: async () => card(null), getDeployment: async () => deployment() }).service.chat("e1", "d1", input, client)).rejects.toBeInstanceOf(AssistantInvariantError);
    await expect(build({ getCard: async () => card(), getDeployment: async () => deployment({ authMethod: "oauth2" }) }).service.chat("e1", "d1", input, client)).rejects.toBeInstanceOf(AssistantInvariantError);
    await expect(build({ getCard: async () => card(), getDeployment: async () => null }).service.chat("e1", "d1", input, client)).rejects.toBeInstanceOf(AssistantNotFoundError);
    await expect(build({}).service.chat("e1", "d1", { message: "  ", sessionId: null }, client)).rejects.toBeInstanceOf(ValidationError);
    expect(send).not.toHaveBeenCalled();
  });

  it("turns agent failures into upstream errors", async () => {
    const { service } = build({ getCard: async () => card(), getDeployment: async () => deployment() });
    for (const result of [{ httpStatus: null, body: null, latencyMs: null, error: "Connection refused" }, ok({ reply: "x" }, 500), ok({ other: 1 }), ok(null)]) {
      await expect(service.chat("e1", "d1", input, clientReturning(result).client)).rejects.toBeInstanceOf(AssistantUpstreamError);
    }
  });

  it("validates the chat config when it is saved", async () => {
    const update = vi.fn();
    const { service } = build({ update });
    await expect(service.update("e1", { chat: { ...chatConfig, path: "//evil.com/x" } })).rejects.toBeInstanceOf(ValidationError);
    await expect(service.update("e1", { chat: { ...chatConfig, path: "api/chat" } })).rejects.toBeInstanceOf(ValidationError);
    await expect(service.update("e1", { chat: { ...chatConfig, traceIdField: "bad key" } })).rejects.toBeInstanceOf(ValidationError);
    expect(update).not.toHaveBeenCalled();
  });
  describe("classifyRisk (ADR-102)", () => {
    const input = { level: "limited" as const, intendedPurpose: "Answers weather questions", knownLimitations: "" };
    const withLevel = (level: AssistantCard["risk"]["level"]) => ({ risk: { level } }) as unknown as AssistantCard;

    it("classifies an unclassified agent and returns the previous level for the audit", async () => {
      const setRisk = vi.fn(async () => withLevel("limited"));
      const { service } = build({ getCard: async () => withLevel(null), setRisk });
      const out = await service.classifyRisk("e1", input, { id: "u1", canLower: false });
      expect(out.previous).toBeNull();
      expect(setRisk).toHaveBeenCalledWith("e1", input, "u1", NOW);
    });

    it("refuses to lower the level unless the actor administers the organization", async () => {
      const setRisk = vi.fn(async () => withLevel("limited"));
      const { service } = build({ getCard: async () => withLevel("high"), setRisk });
      await expect(service.classifyRisk("e1", input, { id: "u1", canLower: false })).rejects.toBeInstanceOf(AssistantForbiddenError);
      expect(setRisk).not.toHaveBeenCalled();
      await expect(service.classifyRisk("e1", input, { id: "u2", canLower: true })).resolves.toMatchObject({ previous: "high" });
    });

    it("validates before touching the store", async () => {
      const getCard = vi.fn();
      const { service } = build({ getCard });
      await expect(service.classifyRisk("e1", { ...input, level: "high", intendedPurpose: "" }, { id: "u1", canLower: true })).rejects.toBeInstanceOf(ValidationError);
      expect(getCard).not.toHaveBeenCalled();
    });
  });
});
