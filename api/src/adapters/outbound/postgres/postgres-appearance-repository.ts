import type { Pool, PoolClient } from "pg";
import type { AppearanceRepository } from "@/application/ports/appearance-repository";
import type { Avatar, AvatarMime } from "@/domain/avatar";
import type { AssistantDisplayMode } from "@/domain/identity";

export class PostgresAppearanceRepository implements AppearanceRepository {
  constructor(private readonly pool: Pool) {}

  async setAssistantAvatar(organizationId: string, avatar: Avatar, imageUrl: string): Promise<void> {
    await this.transaction(async (client) => {
      await client.query(
        `INSERT INTO organization_assistant_avatars (organization_id, upload, upload_mime) VALUES ($1, $2, $3)
         ON CONFLICT (organization_id) DO UPDATE SET upload = EXCLUDED.upload, upload_mime = EXCLUDED.upload_mime, updated_at = now()`,
        [organizationId, Buffer.from(avatar.bytes), avatar.mime],
      );
      await client.query(`UPDATE organizations SET theme = theme || jsonb_build_object('assistantAvatarUrl', $2::text) WHERE id = $1`, [organizationId, imageUrl]);
    });
  }

  async removeAssistantAvatar(organizationId: string): Promise<void> {
    await this.transaction(async (client) => {
      await client.query(`DELETE FROM organization_assistant_avatars WHERE organization_id = $1`, [organizationId]);
      await client.query(`UPDATE organizations SET theme = theme - 'assistantAvatarUrl' WHERE id = $1`, [organizationId]);
    });
  }

  async getAssistantAvatar(organizationId: string): Promise<Avatar | null> {
    const { rows } = await this.pool.query<{ upload: Buffer; upload_mime: AvatarMime }>(`SELECT upload, upload_mime FROM organization_assistant_avatars WHERE organization_id = $1`, [organizationId]);
    return rows[0] ? { bytes: rows[0].upload, mime: rows[0].upload_mime } : null;
  }

  async getAssistantMode(userId: string): Promise<AssistantDisplayMode | null> {
    const { rows } = await this.pool.query<{ assistant_mode: AssistantDisplayMode | null }>(`SELECT assistant_mode FROM user_preferences WHERE user_id = $1`, [userId]);
    return rows[0]?.assistant_mode ?? null;
  }

  async setAssistantMode(userId: string, mode: AssistantDisplayMode | null): Promise<void> {
    await this.pool.query(
      `INSERT INTO user_preferences (user_id, assistant_mode) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET assistant_mode = EXCLUDED.assistant_mode, updated_at = now()`,
      [userId, mode],
    );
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
