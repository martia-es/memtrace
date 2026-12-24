import type { Pool } from "pg";
import type { LlmSettingsRepository, StoredLlmSettings } from "@/application/ports/llm-settings-repository";

export class PostgresLlmSettingsRepository implements LlmSettingsRepository {
  constructor(private readonly pool: Pool) {}

  async get(organizationId: string): Promise<StoredLlmSettings | null> {
    const { rows } = await this.pool.query<{ base_url: string; model: string; api_key_sealed: string; updated_at: Date }>(
      "SELECT base_url, model, api_key_sealed, updated_at FROM organization_llm_settings WHERE organization_id = $1",
      [organizationId],
    );
    const row = rows[0];
    return row ? { baseUrl: row.base_url, model: row.model, apiKeySealed: row.api_key_sealed, updatedAt: row.updated_at.toISOString() } : null;
  }

  async save(organizationId: string, settings: { baseUrl: string; model: string; apiKeySealed: string }, userId: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO organization_llm_settings (organization_id, base_url, model, api_key_sealed, updated_by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (organization_id) DO UPDATE
         SET base_url = EXCLUDED.base_url, model = EXCLUDED.model, api_key_sealed = EXCLUDED.api_key_sealed, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [organizationId, settings.baseUrl, settings.model, settings.apiKeySealed, userId],
    );
  }

  async delete(organizationId: string): Promise<boolean> {
    const result = await this.pool.query("DELETE FROM organization_llm_settings WHERE organization_id = $1", [organizationId]);
    return (result.rowCount ?? 0) > 0;
  }
}
