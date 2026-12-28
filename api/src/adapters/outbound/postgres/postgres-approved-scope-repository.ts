import type { Pool } from "pg";
import type { ApprovedScopeRepository, FindingsToEmail, NewScope } from "@/application/ports/approved-scope-repository";
import type { ApprovedScope, FindingKind, NewFinding, ScopeContent, ScopeFinding } from "@/domain/approved-scope";

interface ScopeRow {
  id: string;
  experiment_id: string;
  environment: string;
  content_text: string;
  hash: string;
  created_at: Date;
  superseded_at: Date | null;
  mutated_at: Date | null;
  mutation_reason: string | null;
}

interface FindingRow {
  id: string;
  scope_id: string;
  experiment_id: string;
  environment: string;
  kind: FindingKind;
  subject: string;
  approved: string | null;
  observed: string;
  trace_id: string | null;
  first_seen_at: Date;
  created_at: Date;
  content_text: string;
  hash: string;
}

const EMPTY: ScopeContent = { experimentId: "", environment: "", approvedBy: { id: "", email: "" }, approvedAt: "", prompts: [], models: [], connections: [], evaluation: null, note: "" };

/** Una ficha estropeada se lee vacía: la auditoría la marca como mutada a partir de los bytes. */
function parseContent(text: string): ScopeContent {
  try {
    return { ...EMPTY, ...(JSON.parse(text) as Partial<ScopeContent>) };
  } catch {
    return EMPTY;
  }
}

function toScope(r: ScopeRow): ApprovedScope {
  return {
    id: r.id,
    experimentId: r.experiment_id,
    environment: r.environment,
    content: parseContent(r.content_text),
    contentText: r.content_text,
    hash: r.hash,
    createdAt: r.created_at.toISOString(),
    supersededAt: r.superseded_at?.toISOString() ?? null,
    mutatedAt: r.mutated_at?.toISOString() ?? null,
    mutationReason: r.mutation_reason,
  };
}

function toFinding(r: FindingRow): ScopeFinding {
  const content = parseContent(r.content_text);
  return {
    id: r.id,
    scopeId: r.scope_id,
    experimentId: r.experiment_id,
    environment: r.environment,
    kind: r.kind,
    subject: r.subject,
    approved: r.approved,
    observed: r.observed,
    traceId: r.trace_id,
    firstSeenAt: r.first_seen_at.toISOString(),
    createdAt: r.created_at.toISOString(),
    approvedBy: content.approvedBy,
    approvedAt: content.approvedAt,
    scopeHash: r.hash,
    evaluation: content.evaluation,
  };
}

const FINDING_SELECT = `SELECT f.*, s.content_text, s.hash FROM scope_findings f JOIN approved_scopes s ON s.id = f.scope_id`;

export class PostgresApprovedScopeRepository implements ApprovedScopeRepository {
  constructor(private readonly pool: Pool) {}

  async create(scope: NewScope): Promise<ApprovedScope> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`UPDATE approved_scopes SET superseded_at = now() WHERE experiment_id = $1 AND environment = $2 AND superseded_at IS NULL`, [scope.experimentId, scope.environment]);
      const { rows } = await client.query<ScopeRow>(
        `INSERT INTO approved_scopes (experiment_id, environment, content_text, hash, approved_by) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [scope.experimentId, scope.environment, scope.contentText, scope.hash, scope.approvedBy],
      );
      await client.query("COMMIT");
      return toScope(rows[0]!);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async list(experimentId: string): Promise<ApprovedScope[]> {
    const { rows } = await this.pool.query<ScopeRow>(`SELECT * FROM approved_scopes WHERE experiment_id = $1 ORDER BY created_at DESC`, [experimentId]);
    return rows.map(toScope);
  }

  async listCurrent(): Promise<Array<ApprovedScope & { serviceName: string }>> {
    const { rows } = await this.pool.query<ScopeRow & { service_name: string }>(
      `SELECT s.*, e.service_name FROM approved_scopes s JOIN experiments e ON e.id = s.experiment_id
        WHERE s.superseded_at IS NULL AND e.lifecycle <> 'retired'`,
    );
    return rows.map((r) => ({ ...toScope(r), serviceName: r.service_name }));
  }

  async listAll(): Promise<ApprovedScope[]> {
    const { rows } = await this.pool.query<ScopeRow>(`SELECT * FROM approved_scopes`);
    return rows.map(toScope);
  }

  async markMutated(scopeId: string, reason: string, at: Date): Promise<void> {
    await this.pool.query(`UPDATE approved_scopes SET mutated_at = $2, mutation_reason = $3 WHERE id = $1 AND mutated_at IS NULL`, [scopeId, at, reason]);
  }

  async recordFindings(findings: NewFinding[]): Promise<number> {
    let created = 0;
    for (const f of findings) {
      const result = await this.pool.query(
        `INSERT INTO scope_findings (scope_id, experiment_id, environment, kind, subject, approved, observed, trace_id, first_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (scope_id, kind, subject, observed) DO NOTHING`,
        [f.scopeId, f.experimentId, f.environment, f.kind, f.subject, f.approved, f.observed, f.traceId, f.firstSeenAt],
      );
      created += result.rowCount ?? 0;
    }
    return created;
  }

  async listFindings(experimentIds: string[], limit: number): Promise<ScopeFinding[]> {
    const { rows } = await this.pool.query<FindingRow>(`${FINDING_SELECT} WHERE f.experiment_id = ANY($1::uuid[]) ORDER BY f.created_at DESC LIMIT $2`, [experimentIds, limit]);
    return rows.map(toFinding);
  }

  async listFindingsToEmail(): Promise<FindingsToEmail[]> {
    const { rows } = await this.pool.query<FindingRow & { experiment_name: string; organization_id: string; recipients: string[] }>(
      `SELECT f.*, s.content_text, s.hash, e.name AS experiment_name, e.organization_id, r.recipients
         FROM scope_findings f
         JOIN approved_scopes s ON s.id = f.scope_id
         JOIN experiments e ON e.id = f.experiment_id
         JOIN assistant_drift_recipients r ON r.experiment_id = f.experiment_id
        WHERE f.emailed_at IS NULL AND cardinality(r.recipients) > 0
        ORDER BY f.experiment_id, f.created_at LIMIT 500`,
    );
    const byExperiment = new Map<string, FindingsToEmail>();
    for (const row of rows) {
      const item = byExperiment.get(row.experiment_id) ?? { experimentId: row.experiment_id, experimentName: row.experiment_name, organizationId: row.organization_id, recipients: row.recipients, findings: [] };
      item.findings.push(toFinding(row));
      byExperiment.set(row.experiment_id, item);
    }
    return [...byExperiment.values()];
  }

  async markEmailed(experimentId: string, findingIds: string[], emailed: number, at: Date): Promise<void> {
    await this.pool.query(`UPDATE scope_findings SET emailed_at = $2 WHERE id = ANY($1::uuid[])`, [findingIds, at]);
    await this.pool.query(`INSERT INTO scope_finding_emails (experiment_id, emailed, at) VALUES ($1, $2, $3)`, [experimentId, emailed, at]);
  }
}
