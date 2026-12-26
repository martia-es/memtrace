import { describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/adapters/inbound/http/rate-limit", () => ({ limitApiKey: async () => null, limitOrganization: async () => null, limitUser: async () => null, rejectedTooOften: async () => null, countRejected: async () => {} }));
vi.mock("@/dependency-container", () => ({
  getHandlers: () => ({ memReadiness: async () => new Response("{}") }),
  getDatasetGeneration: () => ({ getSettings: async () => ({ configured: true }) }),
  getIdentity: () => ({
    identityRepository: {
      resolveApiKey: async (key: string) => (key === "good" ? { experimentId: "e1", serviceName: "s", createdByUserId: "u1" } : null),
      getExperiment: async () => ({ id: "e1", organizationId: "o1", serviceName: "s" }),
    },
  }),
}));

const get = async (experimentId: string, key?: string) => {
  const { GET } = await import("@/app/api/v1/experiments/[experimentId]/mem/readiness/route");
  const headers = key ? { Authorization: `Bearer ${key}` } : undefined;
  return (await GET(new Request("http://x/r", { headers }), { params: Promise.resolve({ experimentId }) })).status;
};

describe("acceso a «Comprobar Mem»", () => {
  it("solo para quien tiene acceso al agente", async () => {
    expect(await get("e1", "good")).toBe(200);
    expect(await get("e2", "good")).toBe(403);
    expect(await get("e1", "bad")).toBe(401);
    expect(await get("e1")).toBe(401);
  });
});
