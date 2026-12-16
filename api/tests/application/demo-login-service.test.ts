import { describe, expect, it } from "vitest";
import { DemoLoginService } from "@/application/demo/demo-login-service";
import type { DemoSessionRepository } from "@/application/ports/demo-session-repository";
import { DEMO_SESSION_TTL_MS, DEMO_USER_EMAIL } from "@/domain/demo";

class FakeSessions implements DemoSessionRepository {
  calls: Array<{ email: string; token: string; expires: Date }> = [];
  constructor(private readonly userExists: boolean) {}
  async createSession(email: string, token: string, expires: Date) {
    this.calls.push({ email, token, expires });
    return this.userExists;
  }
}

describe("DemoLoginService", () => {
  it("opens a session for the demo user that expires after the TTL", async () => {
    const repo = new FakeSessions(true);
    const now = Date.parse("2026-12-16T10:00:00Z");
    const session = await new DemoLoginService(repo, () => now).login();
    expect(session).not.toBeNull();
    expect(repo.calls).toHaveLength(1);
    expect(repo.calls[0]!.email).toBe(DEMO_USER_EMAIL);
    expect(repo.calls[0]!.token).toBe(session!.sessionToken);
    expect(session!.expires.getTime()).toBe(now + DEMO_SESSION_TTL_MS);
  });

  it("generates a different, unguessable-looking token each time", async () => {
    const service = new DemoLoginService(new FakeSessions(true));
    const a = await service.login();
    const b = await service.login();
    expect(a!.sessionToken).not.toBe(b!.sessionToken);
    expect(a!.sessionToken.length).toBeGreaterThanOrEqual(40);
  });

  it("returns null when the demo user does not exist", async () => {
    expect(await new DemoLoginService(new FakeSessions(false)).login()).toBeNull();
  });
});
