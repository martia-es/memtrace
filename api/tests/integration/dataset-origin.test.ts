/**
 * Contra un Postgres real con las migraciones aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://… npm run test:integration`.
 * El origen de un item (ADR-111) sobrevive a las ediciones, y el modelo de IA de una organización se guarda y se borra.
 */
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { PostgresLlmSettingsRepository } from "@/adapters/outbound/postgres/postgres-llm-settings-repository";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("dataset item origin and AI model settings (postgres)", () => {
  let pool: Pool;
  let repo: PostgresIdentityRepository;
  let orgId: string;
  let userId: string;
  let datasetId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    repo = new PostgresIdentityRepository(pool);
    const tag = randomUUID().slice(0, 8);
    userId = (await pool.query("INSERT INTO users (email) VALUES ($1) RETURNING id", [`o-${tag}@test.local`])).rows[0].id;
    orgId = (await pool.query("INSERT INTO organizations (name) VALUES ($1) RETURNING id", [`org-${tag}`])).rows[0].id;
    const experimentId = (await pool.query("INSERT INTO experiments (organization_id, name, service_name) VALUES ($1,$2,$2) RETURNING id", [orgId, `exp-${tag}`])).rows[0].id;
    datasetId = (await repo.createDataset(experimentId, userId, `ds-${tag}`)).id;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM organizations WHERE id = $1", [orgId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.end();
  });

  it("keeps generatedFrom when the item is edited, even if the metadata is replaced", async () => {
    const generatedFrom = { model: "m1", generatedBy: userId, generatedAt: "2026-12-24T00:00:00Z", seedItemIds: [] };
    const [item] = await repo.addDatasetItems(datasetId, userId, [{ input: "a", expectedOutput: "1", metadata: { generatedFrom } }]);
    const version = await repo.commitDatasetChanges(datasetId, userId, { add: [], update: [{ id: item!.id, patch: { input: "b", metadata: { note: "n" } } }], remove: [] });
    const [edited] = await repo.listDatasetItems(version.id);
    expect(edited!.metadata).toEqual({ note: "n", generatedFrom });
    const cleared = await repo.updateDatasetItem(datasetId, edited!.id, userId, { metadata: null });
    expect(cleared!.metadata).toEqual({ generatedFrom });
  });

  it("saves, replaces and deletes the organization's AI model", async () => {
    const settings = new PostgresLlmSettingsRepository(pool);
    await settings.save(orgId, { baseUrl: "https://a.test", model: "m1", apiKeySealed: "v1:x" }, userId);
    await settings.save(orgId, { baseUrl: "https://a.test", model: "m2", apiKeySealed: "v1:y" }, userId);
    expect(await settings.get(orgId)).toMatchObject({ model: "m2", apiKeySealed: "v1:y" });
    expect(await settings.delete(orgId)).toBe(true);
    expect(await settings.get(orgId)).toBeNull();
  });
});
