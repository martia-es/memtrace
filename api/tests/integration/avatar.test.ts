/**
 * Contra un Postgres real (15+) con las migraciones aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://… npm run test:integration`.
 */
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { PostgresAvatarRepository } from "@/adapters/outbound/postgres/postgres-avatar-repository";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("profile photo (postgres)", () => {
  const pool = new Pool({ connectionString: url });
  const repo = new PostgresAvatarRepository(pool);
  afterAll(() => pool.end());

  it("the upload wins over the provider photo, and removing it brings that one back", async () => {
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, image) VALUES ($1, 'old') RETURNING id`, [`avatar-${Date.now()}@example.com`]);
    const id = rows[0]!.id;
    const image = async () => (await pool.query<{ image: string | null }>(`SELECT image FROM users WHERE id = $1`, [id])).rows[0]!.image;

    await repo.setUpload(id, { bytes: new Uint8Array([0xff, 0xd8, 0xff]), mime: "image/jpeg" }, "uploaded");
    expect(await image()).toBe("uploaded");
    expect((await repo.getUpload(id))?.mime).toBe("image/jpeg");

    await repo.removeUpload(id);
    expect(await image()).toBe("old");
    expect(await repo.getUpload(id)).toBeNull();

    await repo.setUpload(id, { bytes: new Uint8Array([0xff, 0xd8, 0xff]), mime: "image/jpeg" }, "uploaded");
    await repo.setProviderImage(id, "new");
    expect(await image()).toBe("uploaded");
    await repo.removeUpload(id);
    expect(await image()).toBe("new");
  });
});
