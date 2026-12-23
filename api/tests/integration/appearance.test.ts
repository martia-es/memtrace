/** Contra un Postgres real con las migraciones aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://…`. */
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { PostgresAppearanceRepository } from "@/adapters/outbound/postgres/postgres-appearance-repository";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("appearance (postgres)", () => {
  const pool = new Pool({ connectionString: url });
  const repo = new PostgresAppearanceRepository(pool);
  const identity = new PostgresIdentityRepository(pool);
  afterAll(() => pool.end());

  it("saving the theme keeps the avatar, and removing it clears the URL", async () => {
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO organizations (name) VALUES ($1) RETURNING id`, [`appearance-${Date.now()}`]);
    const id = rows[0]!.id;
    await repo.setAssistantAvatar(id, { bytes: new Uint8Array([0xff, 0xd8, 0xff]), mime: "image/jpeg" }, "avatar-url");
    const { assistantAvatarUrl: _, ...theme } = (await identity.getOrganization(id))!.theme;
    const saved = await identity.updateOrganizationTheme(id, { ...theme, welcomeMessage: "Hola", chartPreset: "sober" });
    expect(saved.theme).toMatchObject({ assistantAvatarUrl: "avatar-url", welcomeMessage: "Hola", chartPreset: "sober" });

    await repo.removeAssistantAvatar(id);
    expect((await identity.getOrganization(id))!.theme.assistantAvatarUrl).toBeNull();
    expect(await repo.getAssistantAvatar(id)).toBeNull();
  });

  it("stores the assistant view per person", async () => {
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email) VALUES ($1) RETURNING id`, [`pref-${Date.now()}@example.com`]);
    const id = rows[0]!.id;
    expect(await repo.getAssistantMode(id)).toBeNull();
    await repo.setAssistantMode(id, "dock");
    expect(await repo.getAssistantMode(id)).toBe("dock");
    await repo.setAssistantMode(id, null);
    expect(await repo.getAssistantMode(id)).toBeNull();
  });
});
