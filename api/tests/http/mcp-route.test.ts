/**
 * El MCP (ADR-110) con el servicio de tokens real y un repositorio en memoria: quién puede entrar, que ejecute como la persona del
 * token y que solo ofrezca lecturas. La lógica de cada ruta de consulta tiene sus propios tests.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccessTokenService } from "@/application/access-token-service";
import { FakeAccessTokenRepository } from "../support/fake-access-token-repository";

const state = {
  repo: new FakeAccessTokenRepository(),
  experimentsByUser: {} as Record<string, Array<{ id: string; name: string }>>,
};

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/dependency-container", () => ({
  getApiRateLimit: () => ({ hit: async () => null, blocked: async () => null }),
  getAccessTokens: () => new AccessTokenService(state.repo),
  getIdentity: () => ({
    identityRepository: {
      listExperimentsForUser: async (userId: string) => state.experimentsByUser[userId] ?? [],
    },
  }),
}));

const mcp = await import("@/app/api/mcp/route");
const { MCP_TOOLS, pathParams } = await import("@/adapters/inbound/mcp/tools");
const { runTool } = await import("@/adapters/inbound/mcp/server");

const ANA = { id: "u1", email: "ana@example.com", name: "Ana", image: null };
const BEN = { id: "u2", email: "ben@example.com", name: "Ben", image: null };

function rpc(method: string, params: unknown, token?: string, id = 1) {
  return new Request("http://memtrace.test/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
}

async function tokenFor(user: typeof ANA) {
  state.repo.users.set(user.id, user);
  return new AccessTokenService(state.repo).create(user.id, "Claude Code", undefined);
}

beforeEach(() => {
  state.repo = new FakeAccessTokenRepository();
  state.experimentsByUser = { u1: [{ id: "e1", name: "Weather" }], u2: [{ id: "e2", name: "Billing" }] };
});

describe("POST /api/mcp", () => {
  it("rejects a request without token, with a bad one, or with an agent API key", async () => {
    for (const token of [undefined, "mt_pat_nope", "mtk_agentkey"]) {
      const response = await mcp.POST(rpc("tools/list", {}, token));
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toContain("Bearer");
    }
  });

  it("rejects a revoked token", async () => {
    const { token, plaintext } = await tokenFor(ANA);
    await new AccessTokenService(state.repo).revoke(ANA.id, token.id);
    expect((await mcp.POST(rpc("tools/list", {}, plaintext))).status).toBe(401);
  });

  it("lists the tools, all marked read-only", async () => {
    const { plaintext } = await tokenFor(ANA);
    const response = await mcp.POST(rpc("tools/list", {}, plaintext));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean } }> } };
    expect(body.result.tools.map((t) => t.name)).toContain("list_traces");
    expect(body.result.tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it("runs a tool as the person who owns the token, never as someone else", async () => {
    const ana = await tokenFor(ANA);
    const ben = await tokenFor(BEN);
    const asAna = (await (await mcp.POST(rpc("tools/call", { name: "list_experiments", arguments: {} }, ana.plaintext))).json()) as { result: { content: Array<{ text: string }> } };
    const asBen = (await (await mcp.POST(rpc("tools/call", { name: "list_experiments", arguments: {} }, ben.plaintext))).json()) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(asAna.result.content[0]!.text).items).toEqual([{ id: "e1", name: "Weather" }]);
    expect(JSON.parse(asBen.result.content[0]!.text).items).toEqual([{ id: "e2", name: "Billing" }]);
  });

  it("keeps the token out of the REST API: a route called outside the MCP still needs the login session", async () => {
    await tokenFor(ANA);
    const experiments = await import("@/app/api/v1/experiments/route");
    expect((await experiments.GET()).status).toBe(401);
  });

  it("does not accept anything but POST", async () => {
    expect((await mcp.GET()).status).toBe(405);
    expect((await mcp.DELETE()).status).toBe(405);
  });
});

describe("tool catalog", () => {
  it("only reads: every tool maps to a GET route and has unique name", async () => {
    expect(new Set(MCP_TOOLS.map((t) => t.name)).size).toBe(MCP_TOOLS.length);
    for (const tool of MCP_TOOLS) {
      const route = await tool.load();
      expect(typeof route.GET, tool.name).toBe("function");
    }
  });

  it("refuses ids that would change the route", async () => {
    const tool = MCP_TOOLS.find((t) => t.name === "get_trace")!;
    expect(pathParams(tool)).toEqual(["experimentId", "traceId"]);
    const result = await runTool(tool, "http://memtrace.test", { experimentId: "e1", traceId: "../../x" });
    expect(result.isError).toBe(true);
    const missing = await runTool(tool, "http://memtrace.test", { experimentId: "e1" });
    expect(missing.isError).toBe(true);
  });
});
