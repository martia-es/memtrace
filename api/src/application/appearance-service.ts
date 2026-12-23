import type { AppearanceRepository } from "@/application/ports/appearance-repository";
import { assistantAvatarUrl, MAX_AVATAR_BYTES, sniffAvatarMime, type Avatar } from "@/domain/avatar";
import { ValidationError } from "@/domain/errors";
import type { AssistantDisplayMode } from "@/domain/identity";

export class AppearanceService {
  constructor(
    private readonly repo: AppearanceRepository,
    private readonly now: () => number = Date.now,
  ) {}

  async uploadAssistantAvatar(organizationId: string, bytes: Uint8Array): Promise<string> {
    if (bytes.byteLength > MAX_AVATAR_BYTES) throw new ValidationError("The image is too large", { image: `Max ${MAX_AVATAR_BYTES / 1024} KB` });
    const mime = sniffAvatarMime(bytes);
    if (!mime) throw new ValidationError("Unsupported image", { image: "Use a JPG, PNG or WebP image" });
    const url = assistantAvatarUrl(organizationId, this.now());
    await this.repo.setAssistantAvatar(organizationId, { bytes, mime }, url);
    return url;
  }

  removeAssistantAvatar(organizationId: string): Promise<void> {
    return this.repo.removeAssistantAvatar(organizationId);
  }

  getAssistantAvatar(organizationId: string): Promise<Avatar | null> {
    return this.repo.getAssistantAvatar(organizationId);
  }

  getAssistantMode(userId: string): Promise<AssistantDisplayMode | null> {
    return this.repo.getAssistantMode(userId);
  }

  setAssistantMode(userId: string, mode: AssistantDisplayMode | null): Promise<void> {
    return this.repo.setAssistantMode(userId, mode);
  }
}
