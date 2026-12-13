import type { Pool, PoolClient } from "pg";
import type { AvatarRepository } from "@/application/ports/avatar-repository";
import type { Avatar, AvatarMime } from "@/domain/avatar";

export class PostgresAvatarRepository implements AvatarRepository {
  constructor(private readonly pool: Pool) {}

  async setProviderImage(userId: string, image: string | null): Promise<void> {
    await this.transaction(async (client) => {
      await client.query(
        `INSERT INTO user_avatars (user_id, provider_image) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET provider_image = EXCLUDED.provider_image, updated_at = now()`,
        [userId, image],
      );
      await client.query(`UPDATE users SET image = $2 WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM user_avatars WHERE user_id = $1 AND upload IS NOT NULL)`, [userId, image]);
    });
  }

  async setUpload(userId: string, avatar: Avatar, imageUrl: string): Promise<void> {
    await this.transaction(async (client) => {
      // una cuenta anterior a esta tabla todavía tiene en `users.image` la foto del proveedor: se conserva al crear la fila
      await client.query(
        `INSERT INTO user_avatars (user_id, provider_image, upload, upload_mime) SELECT id, image, $2, $3 FROM users WHERE id = $1
         ON CONFLICT (user_id) DO UPDATE SET upload = EXCLUDED.upload, upload_mime = EXCLUDED.upload_mime, updated_at = now()`,
        [userId, Buffer.from(avatar.bytes), avatar.mime],
      );
      await client.query(`UPDATE users SET image = $2 WHERE id = $1`, [userId, imageUrl]);
    });
  }

  async removeUpload(userId: string): Promise<void> {
    await this.transaction(async (client) => {
      const { rows } = await client.query<{ provider_image: string | null }>(
        `UPDATE user_avatars SET upload = NULL, upload_mime = NULL, updated_at = now() WHERE user_id = $1 AND upload IS NOT NULL RETURNING provider_image`,
        [userId],
      );
      if (rows[0]) await client.query(`UPDATE users SET image = $2 WHERE id = $1`, [userId, rows[0].provider_image]);
    });
  }

  async getUpload(userId: string): Promise<Avatar | null> {
    const { rows } = await this.pool.query<{ upload: Buffer; upload_mime: AvatarMime }>(`SELECT upload, upload_mime FROM user_avatars WHERE user_id = $1 AND upload IS NOT NULL`, [userId]);
    return rows[0] ? { bytes: rows[0].upload, mime: rows[0].upload_mime } : null;
  }

  private async transaction(run: (client: PoolClient) => Promise<void>): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await run(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
