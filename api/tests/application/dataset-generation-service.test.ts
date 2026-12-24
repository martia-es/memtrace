import { describe, expect, it, vi } from "vitest";
import { AesSecretBox } from "@/adapters/outbound/crypto/aes-secret-box";
import { DatasetGenerationService } from "@/application/dataset-generation-service";
import type { IdentityRepository } from "@/application/ports/identity-repository";
import type { LlmCompletionRequest } from "@/application/ports/llm-client";
import type { LlmSettingsRepository, StoredLlmSettings } from "@/application/ports/llm-settings-repository";
import { originOf, withoutReservedKeys } from "@/domain/dataset-origin";
import { LlmNotConfiguredError, LlmUpstreamError, ValidationError } from "@/domain/errors";

function setup(reply = '```json\n{"items":[{"input":"b","expectedOutput":"2"},{"input":""}]}\n```') {
  let stored: StoredLlmSettings | null = null;
  const settings: LlmSettingsRepository = {
    get: async () => stored,
    save: async (_o, s) => void (stored = { ...s, updatedAt: "2026-12-24T00:00:00Z" }),
    delete: async () => true,
  };
  const addDatasetItems = vi.fn(async () => []);
  const identity = {
    getLatestDatasetVersion: async () => ({ id: "v1", major: 1, minor: 0 }),
    listDatasetItems: async () => [{ id: "i1", originItemId: "o1", input: "a", expectedOutput: "1" }],
    addDatasetItems,
  } as unknown as IdentityRepository;
  const complete = vi.fn(async (_r: LlmCompletionRequest) => reply);
  const service = new DatasetGenerationService(identity, settings, new AesSecretBox(Buffer.alloc(32, 1).toString("base64")), { complete });
  return { service, complete, addDatasetItems, stored: () => stored };
}

const config = { baseUrl: "https://llm.test/v1", model: "m1", apiKey: "secret-key" };

describe("DatasetGenerationService", () => {
  it("stores the key sealed and never returns it", async () => {
    const { service, stored } = setup();
    const view = await service.saveSettings("org1", config, "u1");
    expect(stored()!.apiKeySealed).not.toContain("secret-key");
    expect(JSON.stringify(view)).not.toContain("secret-key");
    expect(view).toMatchObject({ configured: true, model: "m1" });
  });

  it("never sends a stored key to a different URL", async () => {
    const { service } = setup();
    await service.saveSettings("org1", config, "u1");
    await expect(service.saveSettings("org1", { baseUrl: "https://evil.test", model: "m1" }, "u1")).rejects.toThrow(ValidationError);
    await expect(service.saveSettings("org1", { baseUrl: config.baseUrl, model: "m2" }, "u1")).resolves.toMatchObject({ model: "m2" });
  });

  it("proposes drafts from the selected items without saving anything", async () => {
    const { service, complete, addDatasetItems } = setup();
    await service.saveSettings("org1", config, "u1");
    const result = await service.generate("org1", "ds1", { itemIds: ["i1"], count: 5, instruction: "harder" });
    expect(result).toEqual({ model: "m1", drafts: [{ input: "b", expectedOutput: "2" }], seedItemIds: ["o1"] });
    expect(complete.mock.calls[0]![0]).toMatchObject({ apiKey: "secret-key", baseUrl: config.baseUrl });
    expect(addDatasetItems).not.toHaveBeenCalled();
  });

  it("rejects items outside the latest version, a useless answer and a missing model", async () => {
    const { service } = setup("sorry");
    await expect(service.generate("org1", "ds1", { itemIds: ["i1"], count: 1, instruction: null })).rejects.toThrow(LlmNotConfiguredError);
    await service.saveSettings("org1", config, "u1");
    await expect(service.generate("org1", "ds1", { itemIds: ["other"], count: 1, instruction: null })).rejects.toThrow(ValidationError);
    await expect(service.generate("org1", "ds1", { itemIds: ["i1"], count: 1, instruction: null })).rejects.toThrow(LlmUpstreamError);
  });

  it("marks accepted items as synthetic with the organization's model", async () => {
    const { service, addDatasetItems } = setup();
    await service.saveSettings("org1", config, "u1");
    await service.accept("org1", "ds1", "u1", { items: [{ input: "b", expectedOutput: "2" }], seedItemIds: ["o1"] });
    const [, , items] = addDatasetItems.mock.calls[0] as unknown as [string, string, Array<{ metadata: Record<string, unknown> }>];
    expect(originOf(items[0]!.metadata)).toEqual({ kind: "synthetic", model: "m1" });
  });
});

describe("dataset item origin", () => {
  it("cannot be declared by a client", () => {
    const forged = { promotedFrom: { traceId: "t" }, generatedFrom: { model: "x" }, note: "n" };
    expect(withoutReservedKeys(forged)).toEqual({ note: "n" });
    expect(originOf(withoutReservedKeys(forged))).toEqual({ kind: "manual" });
  });
});
