import { createHash, randomBytes } from "node:crypto";
import type { AccessTokenRepository } from "@/application/ports/access-token-repository";
import { ACCESS_TOKEN_PREFIX, MAX_ACTIVE_TOKENS_PER_USER, isAccessTokenFormat, validateTokenDays, validateTokenName, type AccessToken } from "@/domain/access-token";
import { ValidationError } from "@/domain/errors";
import type { User } from "@/domain/identity";

const DAY_MS = 24 * 60 * 60 * 1000;

export function hashAccessToken(plaintext: string): string {
  return createHash("sha256").update(plaintext).digest("hex");
}

/**
 * Casos de uso de los tokens de acceso personales (ADR-110). Cada persona gestiona solo los suyos; el valor en claro
 * se devuelve una única vez, al crearlo.
 */
export class AccessTokenService {
  constructor(
    private readonly tokens: AccessTokenRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async create(userId: string, rawName: unknown, rawDays: unknown): Promise<{ token: AccessToken; plaintext: string }> {
    const name = validateTokenName(rawName);
    const days = validateTokenDays(rawDays);
    if ((await this.tokens.listActive(userId)).length >= MAX_ACTIVE_TOKENS_PER_USER) {
      throw new ValidationError("too many active tokens", { name: `at most ${MAX_ACTIVE_TOKENS_PER_USER} active tokens; revoke one first` });
    }
    const plaintext = `${ACCESS_TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
    const expiresAt = new Date(this.now().getTime() + days * DAY_MS);
    const token = await this.tokens.create(userId, name, hashAccessToken(plaintext), plaintext.slice(0, ACCESS_TOKEN_PREFIX.length + 4), expiresAt);
    return { token, plaintext };
  }

  list(userId: string): Promise<AccessToken[]> {
    return this.tokens.listActive(userId);
  }

  revoke(userId: string, tokenId: string): Promise<boolean> {
    return this.tokens.revoke(userId, tokenId);
  }

  /** De un `Bearer` al usuario dueño; null si no es un token nuestro, está revocado o caducó. */
  async authenticate(plaintext: string): Promise<{ user: User; tokenId: string } | null> {
    if (!isAccessTokenFormat(plaintext)) return null;
    const found = await this.tokens.resolve(hashAccessToken(plaintext));
    if (!found) return null;
    await this.tokens.touch(found.tokenId).catch(() => undefined);
    return found;
  }
}
