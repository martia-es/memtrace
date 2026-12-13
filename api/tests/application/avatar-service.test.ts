import { describe, expect, it, vi } from "vitest";
import type { AvatarRepository } from "@/application/ports/avatar-repository";
import { AvatarService } from "@/application/avatar-service";
import { MAX_AVATAR_BYTES, sniffAvatarMime } from "@/domain/avatar";
import { ValidationError } from "@/domain/errors";
import { fetchMicrosoftPhoto } from "@/adapters/outbound/identity-provider/microsoft-photo";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

const repo = () => ({ setProviderImage: vi.fn(), setUpload: vi.fn(), removeUpload: vi.fn(), getUpload: vi.fn() }) satisfies AvatarRepository;

describe("AvatarService", () => {
  it("recognises images by their bytes", () => {
    expect([JPEG, PNG, WEBP].map(sniffAvatarMime)).toEqual(["image/jpeg", "image/png", "image/webp"]);
    expect(sniffAvatarMime(new TextEncoder().encode("<svg/>"))).toBeNull();
  });

  it("stores the upload with a versioned url", async () => {
    const r = repo();
    await expect(new AvatarService(r, () => 7).upload("u1", JPEG)).resolves.toBe("/api/v1/users/u1/avatar?v=7");
    expect(r.setUpload).toHaveBeenCalledWith("u1", { bytes: JPEG, mime: "image/jpeg" }, "/api/v1/users/u1/avatar?v=7");
  });

  it("rejects what is not an image or is too large", async () => {
    const r = repo();
    await expect(new AvatarService(r).upload("u1", new TextEncoder().encode("hello"))).rejects.toThrow(ValidationError);
    const big = new Uint8Array(MAX_AVATAR_BYTES + 1);
    big.set(JPEG);
    await expect(new AvatarService(r).upload("u1", big)).rejects.toThrow(ValidationError);
    expect(r.setUpload).not.toHaveBeenCalled();
  });
});

describe("fetchMicrosoftPhoto", () => {
  const answering = (status: number) => (async () => new Response(status === 200 ? JPEG : null, { status })) as typeof fetch;

  it("tells apart a photo, no photo and not knowing", async () => {
    await expect(fetchMicrosoftPhoto("t", answering(200))).resolves.toMatch(/^data:image\/jpeg;base64,/);
    await expect(fetchMicrosoftPhoto("t", answering(404))).resolves.toBeNull();
    await expect(fetchMicrosoftPhoto("t", answering(500))).resolves.toBeUndefined();
    await expect(fetchMicrosoftPhoto(undefined)).resolves.toBeUndefined();
  });
});
