/**
 * Contra un Postgres real con las migraciones aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://… npm run test:integration`.
 * Carpetas de datasets (migración 061): nombre único por experimento, mover y sacar de carpeta, y borrar una carpeta
 * deja sus datasets sin carpeta (no los borra).
 */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { DatasetNameTakenError } from "@/domain/errors";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("dataset folders (postgres)", () => {
  let pool: Pool;
  let repo: PostgresIdentityRepository;
  let userId: string;
  let expId: string;
  let otherExpId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    repo = new PostgresIdentityRepository(pool);
    const stamp = Date.now();
    userId = (await pool.query<{ id: string }>(`INSERT INTO users (email) VALUES ($1) RETURNING id`, [`folders-${stamp}@example.com`])).rows[0]!.id;
    const orgId = (await pool.query<{ id: string }>(`INSERT INTO organizations (name) VALUES ('folders-org') RETURNING id`)).rows[0]!.id;
    const exp = async (svc: string) => (await pool.query<{ id: string }>(`INSERT INTO experiments (organization_id, name, service_name) VALUES ($1, 'e', $2) RETURNING id`, [orgId, `${svc}-${stamp}`])).rows[0]!.id;
    expId = await exp("a");
    otherExpId = await exp("b");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates, lists, renames and deletes folders; names are unique per experiment", async () => {
    const weather = await repo.createDatasetFolder(expId, "Weather");
    await repo.createDatasetFolder(expId, "Security");
    expect((await repo.listDatasetFolders(expId)).map((f) => f.name)).toEqual(["Security", "Weather"]);

    await expect(repo.createDatasetFolder(expId, "Weather")).rejects.toBeInstanceOf(DatasetNameTakenError);
    await expect(repo.renameDatasetFolder(weather.id, "Security")).rejects.toBeInstanceOf(DatasetNameTakenError);
    // otro experimento puede usar el mismo nombre
    await expect(repo.createDatasetFolder(otherExpId, "Weather")).resolves.toMatchObject({ name: "Weather" });

    await repo.renameDatasetFolder(weather.id, "Forecasts");
    expect((await repo.getDatasetFolder(weather.id))?.name).toBe("Forecasts");
  });

  it("moves a dataset into a folder and out again, and renames it", async () => {
    const folder = await repo.createDatasetFolder(expId, "Move-target");
    const dataset = await repo.createDataset(expId, userId, "to-move");
    expect(dataset.folderId).toBeNull();

    await repo.setDatasetFolder(dataset.id, folder.id);
    expect((await repo.getDataset(dataset.id))?.folderId).toBe(folder.id);
    expect((await repo.listDatasets(expId)).find((d) => d.id === dataset.id)?.folderId).toBe(folder.id);

    await repo.setDatasetName(dataset.id, "moved");
    expect((await repo.getDataset(dataset.id))?.name).toBe("moved");

    await repo.setDatasetFolder(dataset.id, null);
    expect((await repo.getDataset(dataset.id))?.folderId).toBeNull();
  });

  it("deleting a folder keeps its datasets, now without a folder", async () => {
    const folder = await repo.createDatasetFolder(expId, "Doomed");
    const dataset = await repo.createDataset(expId, userId, "survivor");
    await repo.setDatasetFolder(dataset.id, folder.id);

    await repo.deleteDatasetFolder(folder.id);

    expect(await repo.getDatasetFolder(folder.id)).toBeNull();
    const kept = await repo.getDataset(dataset.id);
    expect(kept).not.toBeNull();
    expect(kept?.folderId).toBeNull();
  });

  it("deleting the experiment deletes its folders", async () => {
    const orgId = (await pool.query<{ id: string }>(`SELECT organization_id AS id FROM experiments WHERE id = $1`, [expId])).rows[0]!.id;
    const exp = (await pool.query<{ id: string }>(`INSERT INTO experiments (organization_id, name, service_name) VALUES ($1, 'tmp', $2) RETURNING id`, [orgId, `tmp-${Date.now()}`])).rows[0]!.id;
    const folder = await repo.createDatasetFolder(exp, "Gone");
    await pool.query(`DELETE FROM experiments WHERE id = $1`, [exp]);
    expect(await repo.getDatasetFolder(folder.id)).toBeNull();
  });
});
