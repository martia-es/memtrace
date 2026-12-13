import { describe, expect, it, vi } from "vitest";
import { fetchGooglePhoto } from "@/adapters/outbound/identity-provider/google-photo";
import { MAX_AVATAR_BYTES } from "@/domain/avatar";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const URL_OK = "https://lh3.googleusercontent.com/a/x=s96-c";
const answering = (body: Uint8Array<ArrayBuffer>, status = 200) => vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;

describe("fetchGooglePhoto", () => {
  it("copies the photo as a data URI", async () => {
    await expect(fetchGooglePhoto(URL_OK, answering(JPEG))).resolves.toMatch(/^data:image\/jpeg;base64,/);
  });

  it("only downloads https URLs from Google", async () => {
    const fetchFn = answering(JPEG);
    for (const url of ["http://lh3.googleusercontent.com/a", "https://example.com/a", "https://googleusercontent.com.evil.test/a", "nope", undefined]) {
      await expect(fetchGooglePhoto(url, fetchFn)).resolves.toBeUndefined();
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("keeps what there was on errors, non-images and large files", async () => {
    const big = new Uint8Array(MAX_AVATAR_BYTES + 1);
    big.set(JPEG);
    await expect(fetchGooglePhoto(URL_OK, answering(JPEG, 500))).resolves.toBeUndefined();
    await expect(fetchGooglePhoto(URL_OK, answering(new TextEncoder().encode("<html>")))).resolves.toBeUndefined();
    await expect(fetchGooglePhoto(URL_OK, answering(big))).resolves.toBeUndefined();
  });
});
