import type { AvatarRepository } from "@/application/ports/avatar-repository";
import { MAX_AVATAR_BYTES, sniffAvatarMime, uploadedAvatarUrl, type Avatar } from "@/domain/avatar";
import { ValidationError } from "@/domain/errors";

export class AvatarService {
  constructor(
    private readonly repo: AvatarRepository,
    private readonly now: () => number = Date.now,
  ) {}

  syncProviderImage(userId: string, image: string | null): Promise<void> {
    return this.repo.setProviderImage(userId, image);
  }

  async upload(userId: string, bytes: Uint8Array): Promise<string> {
    if (bytes.byteLength > MAX_AVATAR_BYTES) throw new ValidationError("The image is too large", { image: `Max ${MAX_AVATAR_BYTES / 1024} KB` });
    const mime = sniffAvatarMime(bytes);
    if (!mime) throw new ValidationError("Unsupported image", { image: "Use a JPG, PNG or WebP image" });
    const url = uploadedAvatarUrl(userId, this.now());
    await this.repo.setUpload(userId, { bytes, mime }, url);
    return url;
  }

  remove(userId: string): Promise<void> {
    return this.repo.removeUpload(userId);
  }

  get(userId: string): Promise<Avatar | null> {
    return this.repo.getUpload(userId);
  }
}
