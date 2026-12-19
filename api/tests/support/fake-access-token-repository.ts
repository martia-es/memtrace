import type { AccessTokenRepository } from "@/application/ports/access-token-repository";
import type { AccessToken } from "@/domain/access-token";
import type { User } from "@/domain/identity";

/** Repositorio en memoria de tokens de acceso: guarda solo el hash, como el real. */
export class FakeAccessTokenRepository implements AccessTokenRepository {
  rows: Array<AccessToken & { tokenHash: string; revokedAt: Date | null; expiresAtDate: Date }> = [];
  users = new Map<string, User>();
  touched: string[] = [];

  async create(userId: string, name: string, tokenHash: string, tokenPrefix: string, expiresAt: Date): Promise<AccessToken> {
    const token: AccessToken = { id: `t${this.rows.length + 1}`, userId, name, tokenPrefix, createdAt: new Date().toISOString(), expiresAt: expiresAt.toISOString(), lastUsedAt: null };
    this.rows.push({ ...token, tokenHash, revokedAt: null, expiresAtDate: expiresAt });
    return token;
  }

  async listActive(userId: string): Promise<AccessToken[]> {
    return this.rows.filter((r) => r.userId === userId && !r.revokedAt && r.expiresAtDate > new Date()).map(({ tokenHash: _h, revokedAt: _r, expiresAtDate: _e, ...token }) => token);
  }

  async revoke(userId: string, tokenId: string): Promise<boolean> {
    const row = this.rows.find((r) => r.id === tokenId && r.userId === userId && !r.revokedAt);
    if (!row) return false;
    row.revokedAt = new Date();
    return true;
  }

  async resolve(tokenHash: string): Promise<{ user: User; tokenId: string } | null> {
    const row = this.rows.find((r) => r.tokenHash === tokenHash && !r.revokedAt && r.expiresAtDate > new Date());
    const user = row ? this.users.get(row.userId) : undefined;
    return row && user ? { user, tokenId: row.id } : null;
  }

  async touch(tokenId: string): Promise<void> {
    this.touched.push(tokenId);
  }
}
