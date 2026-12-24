/** Cada acción de gobierno y acceso deja rastro (ADR-084): que ninguna se quede sin quien la apunte, y algunas rutas de cabo a rabo. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUDIT_ACTIONS, type AuditEntryInput } from "@/domain/audit";

const entries: AuditEntryInput[] = [];
const user = { id: "u1", email: "ana@example.com" };
const record = async (e: AuditEntryInput) => void entries.push(e);

vi.mock("@/adapters/inbound/http/auth-context", () => ({
  requireUser: async () => user,
  requireAnyPermission: async () => ({ user }),
  ASSISTANT_GOVERN: [],
  ASSISTANT_WRITE: [],
}));
vi.mock("@/adapters/inbound/http/scim-http", () => ({
  noContent: () => new Response(null, { status: 204 }),
  scimBody: async () => ({}),
  scimGuard: async (_r: Request, run: (ctx: { organizationId: string; baseUrl: string }) => Promise<Response>) => run({ organizationId: "org1", baseUrl: "http://x" }),
  scimJson: (body: unknown) => new Response(JSON.stringify(body)),
  scimProblem: (status: number) => new Response(null, { status }),
}));
vi.mock("@/dependency-container", () => ({
  getAudit: () => ({ record, recordBestEffort: record, recordView: record }),
  getIdentity: () => ({
    identityRepository: {
      getExperiment: async () => ({ id: "exp1", organizationId: "org1" }),
      listOrganizationsForUser: async () => [{ id: "org1" }, { id: "org2" }],
    },
  }),
  getAccessTokens: () => ({ create: async () => ({ token: { id: "tok1" }, plaintext: "mtp_secret" }) }),
  getAssistantRegistry: () => ({ undeclareConnection: async () => undefined }),
  getExternalAccess: () => ({ externalRepository: { deleteScimUser: async () => ({ userId: "u9" }) }, externalAccessService: { revokeScim: async () => undefined } }),
}));

const { POST: createToken } = await import("@/app/api/v1/me/tokens/route");
const { DELETE: removeConnection } = await import("@/app/api/v1/experiments/[experimentId]/assistant/connections/[connectionId]/route");
const { DELETE: deprovision } = await import("@/app/api/scim/v2/Users/[id]/route");

beforeEach(() => void (entries.length = 0));

const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : [readFileSync(join(dir, e.name), "utf8")]));

describe("audit actions", () => {
  it("every action has a place that records it", () => {
    const code = sources(join(__dirname, "../../src")).filter((s) => !s.includes("export const AUDIT_ACTIONS")).join("\n");
    expect(AUDIT_ACTIONS.filter((a) => !code.includes(`"${a}"`))).toEqual([]);
  });

  it("a personal token is recorded in each organization of its owner, without the secret", async () => {
    await createToken(new Request("http://x/", { method: "POST", body: "{}" }));
    expect(entries.map((e) => [e.organizationId, e.action, e.targetId])).toEqual([["org1", "token.create", "tok1"], ["org2", "token.create", "tok1"]]);
    expect(JSON.stringify(entries)).not.toContain("mtp_secret");
  });

  it("removing a connection says who did it", async () => {
    await removeConnection(new Request("http://x/"), { params: Promise.resolve({ experimentId: "exp1", connectionId: "c1" }) });
    expect(entries).toMatchObject([{ action: "connection.delete", actorLabel: "ana@example.com", experimentId: "exp1", targetId: "c1" }]);
  });

  it("what the identity provider does is recorded as scim", async () => {
    await deprovision(new Request("http://x/"), { params: Promise.resolve({ id: "s1" }) });
    expect(entries).toMatchObject([{ action: "scim_user.delete", actorLabel: "scim", actorUserId: null, organizationId: "org1" }]);
  });
});
