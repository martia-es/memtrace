/**
 * Contra un Postgres real con todas las migraciones aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://…`.
 * Cubre lo que los fakes no pueden: las restricciones de la migración 067 y las consultas del repositorio (ADR-112).
 */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { PostgresIncidentRepository } from "@/adapters/outbound/postgres/postgres-incident-repository";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("incidents (postgres)", () => {
  let pool: Pool;
  let repo: PostgresIncidentRepository;
  let orgId: string;
  let expId: string;
  let userId: string;
  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    const identity = new PostgresIdentityRepository(pool);
    repo = new PostgresIncidentRepository(pool);
    userId = (await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'Owner') RETURNING id`, [`inc-${stamp}@example.com`])).rows[0]!.id;
    orgId = (await identity.createOrganization(`inc-org-${stamp}`, userId)).id;
    expId = (await identity.createExperiment(orgId, "a", `inc-a-${stamp}`)).id;
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);
    await pool.end();
  });

  it("stores, updates and lists an incident with its history, recipients and notices", async () => {
    const awareAt = "2026-12-20T10:00:00.000Z";
    const id = await repo.create(orgId, userId, { experimentId: expId, title: "Wrong dose", description: "", severity: "serious", ownerUserId: userId, awareAt, alertRuleId: null, alertName: null, traceIds: ["t1"] }, [{ actor: "a@b.com", kind: "opened", detail: "" }]);
    await repo.update(id, { status: "investigating", severity: "death" }, [{ actor: "a@b.com", kind: "status", detail: "investigating" }]);
    const [found] = await repo.list(orgId, [expId]);
    expect(found).toMatchObject({ id, severity: "death", status: "investigating", ownerName: "Owner", awareAt, traceIds: ["t1"], experimentName: "a" });
    expect((await repo.listEvents(id)).map((e) => e.kind)).toEqual(["opened", "status"]);
    await repo.setRecipients(orgId, ["legal@acme.com"]);
    await repo.markNotices(id, ["halfway"]);
    await repo.markNotices(id, ["halfway", "day_before"]);
    const pending = (await repo.listPending()).find((p) => p.incident.id === id)!;
    expect(pending.recipients).toEqual(["legal@acme.com"]);
    expect(pending.sent.sort()).toEqual(["day_before", "halfway"]);
    expect((await repo.listOwnerCandidates(expId)).map((p) => p.userId)).toContain(userId);
    await repo.update(id, { status: "notified", notifiedAt: "2026-12-21T10:00:00.000Z" }, []);
    expect((await repo.listPending()).some((p) => p.incident.id === id)).toBe(false);
  });
});
