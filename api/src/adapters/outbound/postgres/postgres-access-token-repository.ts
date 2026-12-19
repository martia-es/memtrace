import type { Pool } from "pg";
import type { AccessTokenRepository } from "@/application/ports/access-token-repository";
import type { AccessToken } from "@/domain/access-token";
import type { User } from "@/domain/identity";

interface TokenRow {
  id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  created_at: Date | string;
  expires_at: Date | string;
  last_used_at: Date | string | null;
}

const COLUMNS = `id, user_id, name, token_prefix, created_at, expires_at, last_used_at`;
const iso = (value: Date | string): string => new Date(value).toISOString();

function toToken(row: TokenRow): AccessToken {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    lastUsedAt: row.last_used_at ? iso(row.last_used_at) : null,
  };
}

export class PostgresAccessTokenRepository implements AccessTokenRepository {
  constructor(private readonly pool: Pool) {}

  async create(userId: string, name: string, tokenHash: string, tokenPrefix: string, expiresAt: Date): Promise<AccessToken> {
    const { rows } = await this.pool.query<TokenRow>(
      `INSERT INTO access_tokens (user_id, name, token_hash, token_prefix, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
      [userId, name, tokenHash, tokenPrefix, expiresAt],
    );
    const row = rows[0];
    if (!row) throw new Error("failed to insert access token");
    return toToken(row);
  }

  async listActive(userId: string): Promise<AccessToken[]> {
    const { rows } = await this.pool.query<TokenRow>(
      `SELECT ${COLUMNS} FROM access_tokens WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`,
      [userId],
    );
    return rows.map(toToken);
  }

  async revoke(userId: string, tokenId: string): Promise<boolean> {
    const result = await this.pool.query(`UPDATE access_tokens SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`, [tokenId, userId]);
    return (result.rowCount ?? 0) > 0;
  }

  async resolve(tokenHash: string): Promise<{ user: User; tokenId: string } | null> {
    const { rows } = await this.pool.query<{ token_id: string; id: string; email: string; name: string | null; image: string | null }>(
      `SELECT t.id AS token_id, u.id, u.email, u.name, u.image
         FROM access_tokens t JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND t.expires_at > now()`,
      [tokenHash],
    );
    const row = rows[0];
    return row ? { user: { id: row.id, email: row.email, name: row.name, image: row.image }, tokenId: row.token_id } : null;
  }

  async touch(tokenId: string): Promise<void> {
    await this.pool.query(`UPDATE access_tokens SET last_used_at = now() WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute')`, [tokenId]);
  }
}
