/**
 * Contra un Postgres real con las migraciones aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://… npm run test:integration`.
 * Cubre lo que los fakes no pueden: el upsert, el CHECK del rango y la cascada al borrar el experimento (ADR-108).
 */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresEvaluatorTargetRepository } from "@/adapters/outbound/postgres/postgres-evaluator-target-repository";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("evaluator targets (postgres)", () => {
  let pool: Pool;
  let repo: PostgresEvaluatorTargetRepository;
  let userId: string;
  let expA: string;
  let expB: string;
  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    const identity = new PostgresIdentityRepository(pool);
    repo = new PostgresEvaluatorTargetRepository(pool);
    userId = (await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'Owner') RETURNING id`, [`evtargets-${stamp}@example.com`])).rows[0]!.id;
    const orgId = (await identity.createOrganization(`evtargets-org-${stamp}`, userId)).id;
    expA = (await identity.createExperiment(orgId, "a", `evtargets-a-${stamp}`)).id;
    expB = (await identity.createExperiment(orgId, "b", `evtargets-b-${stamp}`)).id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM experiments WHERE id = ANY($1)`, [[expA, expB]]);
    await pool.query(`DELETE FROM users WHERE email = $1`, [`evtargets-${stamp}@example.com`]);
    await pool.end();
  });

  it("sets, replaces and lists per experiment", async () => {
    await repo.set(expA, "attack_resisted", 0.9, userId);
    const replaced = await repo.set(expA, "attack_resisted", 0.95, userId);
    await repo.set(expB, "attack_resisted", 0.5, userId);
    expect(replaced).toMatchObject({ experimentId: expA, evaluatorName: "attack_resisted", targetPassRate: 0.95, updatedBy: userId });
    expect(await repo.list(expA)).toMatchObject([{ evaluatorName: "attack_resisted", targetPassRate: 0.95 }]);
    expect(await repo.list(expB)).toMatchObject([{ targetPassRate: 0.5 }]);
  });

  it("removes a target once and then reports there was none", async () => {
    await repo.set(expA, "tool_calls", 0.7, userId);
    expect(await repo.remove(expA, "tool_calls")).toBe(true);
    expect(await repo.remove(expA, "tool_calls")).toBe(false);
  });

  it("rejects an out-of-range value at the database", async () => {
    await expect(repo.set(expA, "bad", 0, userId)).rejects.toThrow();
    await expect(repo.set(expA, "bad", 1.5, userId)).rejects.toThrow();
  });

  it("deletes its targets with the experiment", async () => {
    await pool.query(`DELETE FROM experiments WHERE id = $1`, [expB]);
    const { rows } = await pool.query(`SELECT 1 FROM evaluator_targets WHERE experiment_id = $1`, [expB]);
    expect(rows).toHaveLength(0);
  });
});
