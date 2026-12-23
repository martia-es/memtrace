import { describe, expect, it } from "vitest";
import { AesSecretBox } from "@/adapters/outbound/crypto/aes-secret-box";
import type { AssistantRegistryService } from "@/application/assistant-registry-service";
import { CiCredentialService } from "@/application/ci-credential-service";
import type { CiCredentialRepository, SealedCiCredential } from "@/application/ports/ci-credential-repository";
import { AssistantInvariantError, CiUnavailableError, ValidationError } from "@/domain/errors";

const KEY = Buffer.alloc(32, 7).toString("base64");
const URL_ = "https://gitlab.com/acme/weather";
const TOKEN = "glpat-abcdefgh123";

function build(opts: { provider?: string; key?: string } = {}) {
  const store = new Map<string, SealedCiCredential>();
  const card = { repo: { url: URL_, provider: opts.provider ?? "gitlab" } };
  const registry = { getCard: async () => card } as unknown as AssistantRegistryService;
  const repo: CiCredentialRepository = {
    get: async (id) => store.get(id) ?? null,
    save: async (id, input) => {
      const saved = { repoUrl: input.repoUrl, tokenSealed: input.tokenSealed, webhookSecretSealed: input.webhookSecretSealed, updatedAt: "2026-12-23T00:00:00Z" };
      store.set(id, saved);
      return saved;
    },
    delete: async (id) => store.delete(id),
  };
  return { service: new CiCredentialService(registry, repo, new AesSecretBox(opts.key ?? KEY)), store, card };
}

describe("CiCredentialService (ADR-064)", () => {
  it("stores the token encrypted and never returns it", async () => {
    const { service, store } = build();
    const saved = await service.save("e1", ` ${TOKEN} `, "u1");
    expect(JSON.stringify([...store.values()])).not.toContain(TOKEN);
    expect(JSON.stringify([...store.values()])).not.toContain(saved.webhookSecret);
    expect(JSON.stringify(saved)).not.toContain(TOKEN);
    expect(await service.status("e1")).toMatchObject({ configured: true, matchesRepo: true });
    expect(await service.token("e1", URL_)).toBe(TOKEN);
  });

  it("verifies the webhook secret of that agent only", async () => {
    const { service } = build();
    const { webhookSecret } = await service.save("e1", TOKEN, "u1");
    expect(await service.verifyWebhook("e1", webhookSecret)).toBe(true);
    expect(await service.verifyWebhook("e1", "x".repeat(64))).toBe(false);
    expect(await service.verifyWebhook("e2", webhookSecret)).toBe(false);
    expect(await service.verifyWebhook("e1", null)).toBe(false);
  });

  it("refuses the token once the repository changes", async () => {
    const { service, card } = build();
    await service.save("e1", TOKEN, "u1");
    card.repo.url = "https://gitlab.com/acme/other";
    await expect(service.token("e1", card.repo.url)).rejects.toThrow(/repository changed/);
    expect(await service.status("e1")).toMatchObject({ configured: true, matchesRepo: false });
  });

  it("cannot be copied to another agent, nor read with another key", async () => {
    const { service, store } = build();
    await service.save("e1", TOKEN, "u1");
    store.set("e2", store.get("e1")!);
    await expect(service.token("e2", URL_)).rejects.toBeInstanceOf(CiUnavailableError);
    const sealed = store.get("e1")!.tokenSealed;
    expect(() => new AesSecretBox(Buffer.alloc(32, 8).toString("base64")).open(sealed, "ci-token:e1")).toThrow(CiUnavailableError);
  });

  it("needs a GitLab repository, a plausible token and the server key", async () => {
    await expect(build({ provider: "github" }).service.save("e1", TOKEN, "u1")).rejects.toBeInstanceOf(AssistantInvariantError);
    await expect(build().service.save("e1", "has space in it", "u1")).rejects.toBeInstanceOf(ValidationError);
    await expect(build({ key: "short" }).service.save("e1", TOKEN, "u1")).rejects.toBeInstanceOf(CiUnavailableError);
  });
});
