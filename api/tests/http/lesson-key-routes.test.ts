import { beforeEach, describe, expect, it, vi } from "vitest";

/** La clave del agente (sin sesión): lee y propone lo suyo; nada de otro agente, y aprobar o activar siguen pidiendo persona. */
const propose = vi.fn(async () => ({}));
const active = vi.fn(async () => []);

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/adapters/inbound/http/rate-limit", () => ({ limitApiKey: async () => null, limitOrganization: async () => null, limitUser: async () => null, rejectedTooOften: async () => null, countRejected: async () => {} }));
vi.mock("@/dependency-container", () => ({
  getLessons: () => ({ active, propose }),
  getAudit: () => ({ recordBestEffort: async () => {} }),
  getIdentity: () => ({
    identityRepository: {
      resolveApiKey: async (key: string) => (key === "good" ? { experimentId: "e1", serviceName: "s", createdByUserId: "u1" } : null),
      getExperiment: async () => ({ id: "e1", organizationId: "o1", serviceName: "s" }),
    },
  }),
}));

const call = (path: string, key: string, init: RequestInit = {}) => new Request(`http://x${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" } });
const params = (experimentId: string) => ({ params: Promise.resolve({ experimentId }) });

beforeEach(() => vi.clearAllMocks());

describe("lecciones con la clave del agente", () => {
  it("lee las activas de su agente", async () => {
    const { GET } = await import("@/app/api/v1/experiments/[experimentId]/lessons/active/route");
    expect((await GET(call("/a?environment=dev&tool=t", "good"), params("e1"))).status).toBe(200);
    expect(active).toHaveBeenCalledWith("e1", "dev", { tools: ["t"], intents: [], errorCategories: [] });
    expect((await GET(call("/a?environment=dev", "good"), params("e2"))).status).toBe(403);
    expect((await GET(call("/a?environment=dev", "bad"), params("e1"))).status).toBe(401);
  });

  it("propone, con quién creó la clave como autor", async () => {
    const { POST } = await import("@/app/api/v1/experiments/[experimentId]/lessons/route");
    expect((await POST(call("/l", "good", { method: "POST", body: "{}" }), params("e1"))).status).toBe(201);
    expect(propose).toHaveBeenCalledWith("e1", { userId: "u1", email: "api-key" }, {});
  });

  it("no puede aprobar ni activar", async () => {
    const transition = await import("@/app/api/v1/experiments/[experimentId]/lessons/[lessonId]/transition/route");
    const activation = await import("@/app/api/v1/experiments/[experimentId]/lessons/[lessonId]/activations/[environment]/route");
    const lesson = { params: Promise.resolve({ experimentId: "e1", lessonId: "l1", environment: "pro" }) };
    expect((await transition.POST(call("/t", "good", { method: "POST", body: '{"to":"approved"}' }), lesson)).status).toBe(401);
    expect((await activation.PUT(call("/x", "good", { method: "PUT" }), lesson)).status).toBe(401);
  });
});
