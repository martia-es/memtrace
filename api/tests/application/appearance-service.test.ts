import { describe, expect, it, vi } from "vitest";
import { AppearanceService } from "@/application/appearance-service";
import type { AppearanceRepository } from "@/application/ports/appearance-repository";
import { MAX_AVATAR_BYTES } from "@/domain/avatar";

const repo = () => ({ setAssistantAvatar: vi.fn() }) as unknown as AppearanceRepository;

describe("assistant avatar", () => {
  it("accepts an image by its bytes and versions the URL", async () => {
    const r = repo();
    const url = await new AppearanceService(r, () => 7).uploadAssistantAvatar("org", new Uint8Array([0xff, 0xd8, 0xff]));
    expect(url).toBe("/api/v1/organizations/org/assistant-avatar?v=7");
    expect(r.setAssistantAvatar).toHaveBeenCalledWith("org", expect.objectContaining({ mime: "image/jpeg" }), url);
  });

  it("rejects other files and too large images", async () => {
    const r = repo();
    const service = new AppearanceService(r);
    await expect(service.uploadAssistantAvatar("org", new TextEncoder().encode("<svg/>"))).rejects.toThrow("Unsupported");
    await expect(service.uploadAssistantAvatar("org", new Uint8Array(MAX_AVATAR_BYTES + 1))).rejects.toThrow("too large");
    expect(r.setAssistantAvatar).not.toHaveBeenCalled();
  });
});
