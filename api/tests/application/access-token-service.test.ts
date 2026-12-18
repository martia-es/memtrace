import { describe, expect, it } from "vitest";
import { AccessTokenService, hashAccessToken } from "@/application/access-token-service";
import { MAX_ACTIVE_TOKENS_PER_USER } from "@/domain/access-token";
import { ValidationError } from "@/domain/errors";
import { FakeAccessTokenRepository } from "../support/fake-access-token-repository";

const ANA = { id: "u1", email: "ana@example.com", name: "Ana", image: null };

function setup() {
  const repo = new FakeAccessTokenRepository();
  repo.users.set(ANA.id, ANA);
  return { repo, service: new AccessTokenService(repo) };
}

describe("AccessTokenService (ADR-110)", () => {
  it("returns the plain value once and stores only its hash", async () => {
    const { repo, service } = setup();
    const { token, plaintext } = await service.create("u1", "Claude Code", undefined);
    expect(plaintext.startsWith("mt_pat_")).toBe(true);
    expect(repo.rows[0]!.tokenHash).toBe(hashAccessToken(plaintext));
    expect(JSON.stringify(repo.rows)).not.toContain(plaintext);
    expect(plaintext.startsWith(token.tokenPrefix)).toBe(true);
    expect(JSON.stringify(await service.list("u1"))).not.toContain(plaintext);
  });

  it("expires in 90 days by default and accepts 1 to 365", async () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const service = new AccessTokenService(new FakeAccessTokenRepository(), () => now);
    expect((await service.create("u1", "a", undefined)).token.expiresAt).toBe("2026-04-01T00:00:00.000Z");
    expect((await service.create("u1", "b", 1)).token.expiresAt).toBe("2026-01-02T00:00:00.000Z");
    await expect(service.create("u1", "c", 366)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.create("u1", "d", 0)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.create("u1", "e", 1.5)).rejects.toBeInstanceOf(ValidationError);
  });

  it("requires a name", async () => {
    const { service } = setup();
    await expect(service.create("u1", "  ", undefined)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.create("u1", undefined, undefined)).rejects.toBeInstanceOf(ValidationError);
  });

  it("limits the active tokens per person, and a revoked one frees a slot", async () => {
    const { service } = setup();
    for (let i = 0; i < MAX_ACTIVE_TOKENS_PER_USER; i++) await service.create("u1", `t${i}`, undefined);
    await expect(service.create("u1", "one more", undefined)).rejects.toBeInstanceOf(ValidationError);
    const [first] = await service.list("u1");
    await service.revoke("u1", first!.id);
    await expect(service.create("u1", "now fits", undefined)).resolves.toBeDefined();
  });

  it("authenticates a valid token and records its use", async () => {
    const { repo, service } = setup();
    const { plaintext } = await service.create("u1", "Claude Code", undefined);
    const found = await service.authenticate(plaintext);
    expect(found?.user.id).toBe("u1");
    expect(repo.touched).toEqual([found!.tokenId]);
  });

  it("rejects an unknown, malformed, revoked or expired token", async () => {
    const { repo, service } = setup();
    const { token, plaintext } = await service.create("u1", "Claude Code", undefined);
    expect(await service.authenticate("mt_pat_unknown")).toBeNull();
    expect(await service.authenticate("mtk_agentkey")).toBeNull(); // una API key de agente no vale
    expect(await service.authenticate("")).toBeNull();
    await service.revoke("u1", token.id);
    expect(await service.authenticate(plaintext)).toBeNull();

    const second = await service.create("u1", "other", undefined);
    repo.rows.find((r) => r.id === second.token.id)!.expiresAtDate = new Date(Date.now() - 1000);
    expect(await service.authenticate(second.plaintext)).toBeNull();
  });

  it("lets nobody revoke someone else's token", async () => {
    const { service } = setup();
    const { token, plaintext } = await service.create("u1", "Claude Code", undefined);
    expect(await service.revoke("u2", token.id)).toBe(false);
    expect(await service.authenticate(plaintext)).not.toBeNull();
  });
});
