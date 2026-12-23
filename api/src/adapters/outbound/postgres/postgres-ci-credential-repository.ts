import type { Pool } from "pg";
import type { CiCredentialRepository, SealedCiCredential } from "@/application/ports/ci-credential-repository";

interface Row {
  repo_url: string;
  token_sealed: string;
  webhook_secret_sealed: string;
  updated_at: Date | string;
}

const COLUMNS = "repo_url, token_sealed, webhook_secret_sealed, updated_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const toCredential = (r: Row): SealedCiCredential => ({
  repoUrl: r.repo_url,
  tokenSealed: r.token_sealed,
  webhookSecretSealed: r.webhook_secret_sealed,
  updatedAt: new Date(r.updated_at).toISOString(),
});

export class PostgresCiCredentialRepository implements CiCredentialRepository {
  constructor(private readonly pool: Pool) {}

  async get(experimentId: string): Promise<SealedCiCredential | null> {
    if (!UUID.test(experimentId)) return null;
    const { rows } = await this.pool.query<Row>(`SELECT ${COLUMNS} FROM agent_ci_credentials WHERE experiment_id = $1`, [experimentId]);
    return rows[0] ? toCredential(rows[0]) : null;
  }

  async save(experimentId: string, input: Omit<SealedCiCredential, "updatedAt"> & { updatedBy: string }): Promise<SealedCiCredential> {
    const { rows } = await this.pool.query<Row>(
      `INSERT INTO agent_ci_credentials (experiment_id, repo_url, token_sealed, webhook_secret_sealed, updated_by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (experiment_id) DO UPDATE
         SET repo_url = $2, token_sealed = $3, webhook_secret_sealed = $4, updated_by = $5, updated_at = now()
       RETURNING ${COLUMNS}`,
      [experimentId, input.repoUrl, input.tokenSealed, input.webhookSecretSealed, input.updatedBy],
    );
    return toCredential(rows[0]!);
  }

  async delete(experimentId: string): Promise<boolean> {
    const result = await this.pool.query(`DELETE FROM agent_ci_credentials WHERE experiment_id = $1`, [experimentId]);
    return (result.rowCount ?? 0) > 0;
  }
}
