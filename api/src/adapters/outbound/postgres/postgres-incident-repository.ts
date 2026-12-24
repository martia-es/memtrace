import type { Pool, PoolClient } from "pg";
import type { IncidentRepository, NewIncidentEvent, PendingIncident, PersonRef } from "@/application/ports/incident-repository";
import type { Incident, IncidentChanges, IncidentEvent, IncidentSeverity, IncidentStatus, NewIncident } from "@/domain/incident";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row {
  id: string;
  organization_id: string;
  experiment_id: string;
  experiment_name: string;
  risk_level: string | null;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  owner_user_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  aware_at: Date;
  notified_at: Date | null;
  alert_rule_id: string | null;
  alert_name: string | null;
  trace_ids: string[];
  created_at: Date;
  updated_at: Date;
}

const SELECT = `SELECT i.*, e.name AS experiment_name, e.risk_level, COALESCE(u.name, u.email) AS owner_name, u.email AS owner_email
                  FROM incidents i
                  JOIN experiments e ON e.id = i.experiment_id
                  LEFT JOIN users u ON u.id = i.owner_user_id`;

const toIncident = (r: Row): Incident => ({
  id: r.id,
  organizationId: r.organization_id,
  experimentId: r.experiment_id,
  experimentName: r.experiment_name,
  riskLevel: r.risk_level,
  title: r.title,
  description: r.description,
  severity: r.severity,
  status: r.status,
  ownerUserId: r.owner_user_id,
  ownerName: r.owner_name,
  awareAt: r.aware_at.toISOString(),
  notifiedAt: r.notified_at?.toISOString() ?? null,
  alertRuleId: r.alert_rule_id,
  alertName: r.alert_name,
  traceIds: r.trace_ids,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});

const COLUMNS: Record<string, string> = {
  title: "title",
  description: "description",
  severity: "severity",
  status: "status",
  ownerUserId: "owner_user_id",
  awareAt: "aware_at",
  notifiedAt: "notified_at",
  traceIds: "trace_ids",
};

export class PostgresIncidentRepository implements IncidentRepository {
  constructor(private readonly pool: Pool) {}

  async list(organizationId: string, experimentIds: string[]): Promise<Incident[]> {
    const ids = experimentIds.filter((id) => UUID.test(id));
    if (!UUID.test(organizationId) || ids.length === 0) return [];
    const { rows } = await this.pool.query<Row>(`${SELECT} WHERE i.organization_id = $1 AND i.experiment_id = ANY($2) ORDER BY i.aware_at DESC`, [organizationId, ids]);
    return rows.map(toIncident);
  }

  async get(organizationId: string, incidentId: string): Promise<Incident | null> {
    if (!UUID.test(organizationId) || !UUID.test(incidentId)) return null;
    const { rows } = await this.pool.query<Row>(`${SELECT} WHERE i.organization_id = $1 AND i.id = $2`, [organizationId, incidentId]);
    return rows[0] ? toIncident(rows[0]) : null;
  }

  async listEvents(incidentId: string): Promise<IncidentEvent[]> {
    const { rows } = await this.pool.query<{ at: Date; actor_label: string; kind: string; detail: string }>(
      `SELECT at, actor_label, kind, detail FROM incident_events WHERE incident_id = $1 ORDER BY id`,
      [incidentId],
    );
    return rows.map((r) => ({ at: r.at.toISOString(), actor: r.actor_label, kind: r.kind, detail: r.detail }));
  }

  async create(organizationId: string, userId: string, input: NewIncident & { alertName: string | null }, events: NewIncidentEvent[]): Promise<string> {
    return this.transaction(async (client) => {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO incidents (organization_id, experiment_id, title, description, severity, owner_user_id, aware_at, alert_rule_id, alert_name, trace_ids, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [organizationId, input.experimentId, input.title, input.description, input.severity, input.ownerUserId, input.awareAt, input.alertRuleId, input.alertName, input.traceIds, userId],
      );
      const id = rows[0]!.id;
      await this.insertEvents(client, id, events);
      return id;
    });
  }

  async update(incidentId: string, changes: IncidentChanges & { notifiedAt?: string | null }, events: NewIncidentEvent[]): Promise<void> {
    await this.transaction(async (client) => {
      const sets: string[] = ["updated_at = now()"];
      const values: unknown[] = [incidentId];
      for (const [key, value] of Object.entries(changes)) {
        const column = COLUMNS[key];
        if (!column || value === undefined) continue;
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      }
      await client.query(`UPDATE incidents SET ${sets.join(", ")} WHERE id = $1`, values);
      await this.insertEvents(client, incidentId, events);
    });
  }

  async listOwnerCandidates(experimentId: string): Promise<PersonRef[]> {
    if (!UUID.test(experimentId)) return [];
    const { rows } = await this.pool.query<{ id: string; name: string }>(
      `SELECT u.id, COALESCE(u.name, u.email) AS name FROM users u
        WHERE u.id IN (SELECT user_id FROM experiment_memberships WHERE experiment_id = $1
                       UNION SELECT om.user_id FROM org_memberships om JOIN experiments e ON e.organization_id = om.organization_id WHERE e.id = $1)
        ORDER BY name`,
      [experimentId],
    );
    return rows.map((r) => ({ userId: r.id, name: r.name }));
  }

  async getRecipients(organizationId: string): Promise<string[]> {
    if (!UUID.test(organizationId)) return [];
    const { rows } = await this.pool.query<{ emails: string[] }>(`SELECT emails FROM incident_recipients WHERE organization_id = $1`, [organizationId]);
    return rows[0]?.emails ?? [];
  }

  async setRecipients(organizationId: string, emails: string[]): Promise<void> {
    await this.pool.query(
      `INSERT INTO incident_recipients (organization_id, emails) VALUES ($1, $2) ON CONFLICT (organization_id) DO UPDATE SET emails = EXCLUDED.emails`,
      [organizationId, emails],
    );
  }

  async listPending(): Promise<PendingIncident[]> {
    const { rows } = await this.pool.query<Row & { recipients: string[] | null; sent: string[] | null }>(
      `SELECT q.*, r.emails AS recipients, (SELECT array_agg(n.kind) FROM incident_notices n WHERE n.incident_id = q.id) AS sent
         FROM (${SELECT} WHERE i.status IN ('open', 'investigating')) q
         LEFT JOIN incident_recipients r ON r.organization_id = q.organization_id`,
    );
    return rows.map((r) => ({ incident: toIncident(r), ownerEmail: r.owner_email, recipients: r.recipients ?? [], sent: r.sent ?? [] }));
  }

  async markNotices(incidentId: string, kinds: string[]): Promise<void> {
    await this.pool.query(`INSERT INTO incident_notices (incident_id, kind) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [incidentId, kinds]);
  }

  private async insertEvents(client: PoolClient, incidentId: string, events: NewIncidentEvent[]): Promise<void> {
    for (const e of events) {
      await client.query(`INSERT INTO incident_events (incident_id, actor_label, kind, detail) VALUES ($1, $2, $3, $4)`, [incidentId, e.actor, e.kind, e.detail]);
    }
  }

  private async transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
