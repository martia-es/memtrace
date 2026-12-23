/**
 * Demo login route (Docker Compose demo only). The important part is the OFF state: without MEMTRACE_DEMO_LOGIN=1 (Kubernetes,
 * Helm) the endpoint must answer 404 and never open a session.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoLoginService } from "@/application/demo/demo-login-service";
import type { DemoSessionRepository } from "@/application/ports/demo-session-repository";

const sessions: DemoSessionRepository & { calls: number } = {
  calls: 0,
  async createSession() {
    this.calls++;
    return true;
  },
};
const state = { demo: null as DemoLoginService | null };

vi.mock("@/dependency-container", () => ({ getDemoLogin: () => state.demo, getApiRateLimit: () => ({ hit: async () => null, blocked: async () => null }) }));

const route = await import("@/app/api/v1/demo/login/route");

beforeEach(() => {
  sessions.calls = 0;
  state.demo = null;
});

describe("demo login route", () => {
  it("is off by default: GET says so and POST answers 404 without opening a session", async () => {
    expect(await (await route.GET()).json()).toEqual({ enabled: false });
    const res = await route.POST(new Request("http://x/api/v1/demo/login", { method: "POST" }));
    expect(res.status).toBe(404);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect(sessions.calls).toBe(0);
  });

  it("when on, GET says enabled and POST sets an HttpOnly session cookie", async () => {
    state.demo = new DemoLoginService(sessions);
    expect(await (await route.GET()).json()).toEqual({ enabled: true });
    const res = await route.POST(new Request("http://x/api/v1/demo/login", { method: "POST" }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("Set-Cookie")!;
    expect(cookie).toMatch(/^authjs\.session-token=[A-Za-z0-9_-]{40,}; Path=\/; HttpOnly; SameSite=Lax; Expires=/);
    expect(sessions.calls).toBe(1);
  });

  it("answers 503 with a hint when the demo user was never seeded", async () => {
    state.demo = new DemoLoginService({ createSession: async () => false });
    const res = await route.POST(new Request("http://x/api/v1/demo/login", { method: "POST" }));
    expect(res.status).toBe(503);
    expect(res.headers.get("Set-Cookie")).toBeNull();
  });
});

describe("getDemoLogin (dependency container)", () => {
  const original = process.env.MEMTRACE_DEMO_LOGIN;
  afterEach(() => {
    if (original === undefined) delete process.env.MEMTRACE_DEMO_LOGIN;
    else process.env.MEMTRACE_DEMO_LOGIN = original;
    vi.resetModules();
  });

  it("is null unless MEMTRACE_DEMO_LOGIN is exactly 1", async () => {
    vi.doUnmock("@/dependency-container");
    vi.resetModules();
    const container = await import("@/dependency-container");
    for (const value of [undefined, "", "0", "true", "yes"]) {
      if (value === undefined) delete process.env.MEMTRACE_DEMO_LOGIN;
      else process.env.MEMTRACE_DEMO_LOGIN = value;
      expect(container.getDemoLogin()).toBeNull();
    }
    process.env.MEMTRACE_DEMO_LOGIN = "1";
    expect(container.getDemoLogin()).not.toBeNull();
  });
});
