/** `list_incidents` y `get_incident` por MCP (ADR-112): ejecutan la ruta con la persona del token y el servicio real, así que heredan sus permisos. */
import { describe, expect, it, vi } from "vitest";
import { AccessTokenService } from "@/application/access-token-service";
import { IncidentService } from "@/application/incident-service";
import { FakeAccessTokenRepository } from "../support/fake-access-token-repository";

const ORG = "org-1";
const EXP = "11111111-1111-1111-1111-111111111111";
const INCIDENT = { id: "i1", organizationId: ORG, experimentId: EXP, title: "Wrong dose", severity: "serious", status: "open", awareAt: "2026-12-20T00:00:00.000Z" };
const state = { repo: new FakeAccessTokenRepository() };

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/dependency-container", () => ({
  getApiRateLimit: () => ({ hit: async () => null, blocked: async () => null }),
  getAccessTokens: () => new AccessTokenService(state.repo),
  getIdentity: () => ({
    identityRepository: { listExperimentsForUser: async () => [], getExperiment: async () => null },
    authorizationService: { resolveExperimentAccess: async () => null },
  }),
  getIncidents: () =>
    new IncidentService({
      repo: { list: async (_org: string, ids: string[]) => (ids.includes(EXP) ? [INCIDENT] : []), get: async () => INCIDENT, listEvents: async () => [], listOwnerCandidates: async () => [] } as never,
      audit: {} as never,
      alertName: async () => null,
      experimentsFor: async (userId) => (userId === "u1" ? ([{ id: EXP, organizationId: ORG, name: "A", permissions: ["experiment:read"] }] as never) : []),
    }),
}));

const mcp = await import("@/app/api/mcp/route");

async function call(userId: string, name: string, args: Record<string, string>) {
  const user = { id: userId, email: `${userId}@example.com`, name: userId, image: null };
  state.repo.users.set(userId, user);
  const { plaintext } = await new AccessTokenService(state.repo).create(userId, "test", undefined);
  const request = new Request("http://memtrace.test/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${plaintext}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const body = (await (await mcp.POST(request)).json()) as { result: { isError?: boolean; content: Array<{ text: string }> } };
  return { isError: body.result.isError === true, text: body.result.content[0]!.text };
}

describe("incident tools over MCP", () => {
  it("lists and reads an incident for someone who can read the agent", async () => {
    const list = await call("u1", "list_incidents", { organizationId: ORG });
    expect(JSON.parse(list.text).items[0]).toMatchObject({ id: "i1", dueAt: "2027-01-04T00:00:00.000Z", canManage: false });
    const one = await call("u1", "get_incident", { organizationId: ORG, incidentId: "i1" });
    expect(JSON.parse(one.text).incident.title).toBe("Wrong dose");
  });

  it("shows nothing to someone who cannot", async () => {
    expect(JSON.parse((await call("u2", "list_incidents", { organizationId: ORG })).text).items).toEqual([]);
    const one = await call("u2", "get_incident", { organizationId: ORG, incidentId: "i1" });
    expect(one.isError).toBe(true);
    expect(one.text).not.toContain("Wrong dose");
  });
});
