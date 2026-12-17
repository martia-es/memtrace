/**
 * Contra un Postgres real (15+) con las migraciones 001-032 aplicadas. Opt-in: `POSTGRES_INTEGRATION_URL=postgres://… npm run test:integration`.
 * Cubre lo que los fakes no pueden: las restricciones de la migración 032 (nombre único por organización, versiones
 * inmutables, numeración atómica), los tags con su historial, el prompt de varios agentes y los permisos por rol (ADR-067).
 */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { PostgresPromptRepository } from "@/adapters/outbound/postgres/postgres-prompt-repository";
import { PromptService } from "@/application/prompt-service";
import { PromptInvariantError, PromptNotFoundError, PromptPromoteForbiddenError } from "@/domain/errors";
import { hashOverrideToken } from "@/application/prompt-service";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url)("prompt registry (postgres)", () => {
  let pool: Pool;
  let service: PromptService;
  let identity: PostgresIdentityRepository;
  let orgId: string;
  let otherOrgId: string;
  let agentA: string;
  let agentB: string;
  let foreignAgent: string;
  let userId: string;
  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`; // único por fichero: los ficheros arrancan a la vez y limpian por `%-${stamp}@…`

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    identity = new PostgresIdentityRepository(pool);
    service = new PromptService(new PostgresPromptRepository(pool));
    userId = (await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'Owner') RETURNING id`, [`prompts-${stamp}@example.com`])).rows[0]!.id;
    orgId = (await identity.createOrganization(`prompts-org-${stamp}`, userId)).id;
    otherOrgId = (await identity.createOrganization(`prompts-other-${stamp}`, userId)).id;
    agentA = (await identity.createExperiment(orgId, "weather", `weather-${stamp}`)).id;
    agentB = (await identity.createExperiment(orgId, "geo", `geo-${stamp}`)).id;
    foreignAgent = (await identity.createExperiment(otherOrgId, "other", `other-${stamp}`)).id;
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM organizations WHERE id = ANY($1::uuid[])`, [[orgId, otherOrgId]]);
    await pool.query(`DELETE FROM users WHERE email LIKE $1`, [`%-${stamp}@example.com`]);
    await pool.end();
  });

  it("creates a prompt with version 1 linked to its agents", async () => {
    const detail = await service.create(orgId, userId, { name: "create-basic", content: "Hola {{nombre}}", experimentIds: [agentA, agentB] });
    expect(detail.prompt.experimentIds.sort()).toEqual([agentA, agentB].sort());
    expect(detail.versions[0]).toMatchObject({ version: 1, variables: ["nombre"], parentVersion: null });
    expect(detail.environmentKeys).toEqual(["dev", "pre", "pro"]);
  });

  it("refuses a repeated name in the same organization but allows it in another", async () => {
    await service.create(orgId, userId, { name: "dup-name", content: "uno" });
    await expect(service.create(orgId, userId, { name: "dup-name", content: "dos" })).rejects.toBeInstanceOf(PromptInvariantError);
    await expect(service.create(otherOrgId, userId, { name: "dup-name", content: "tres" })).resolves.toBeDefined();
  });

  it("does not leave a half-created prompt when the first version fails", async () => {
    await expect(pool.query(`INSERT INTO prompt_versions (prompt_id, version, content, content_hash) VALUES (gen_random_uuid(), 1, 'x', 'h')`)).rejects.toBeDefined();
    const before = (await pool.query(`SELECT count(*)::int AS n FROM prompts WHERE organization_id = $1`, [orgId])).rows[0].n as number;
    await expect(service.create(orgId, userId, { name: "tx-blank", content: "   " })).rejects.toBeDefined();
    expect((await pool.query(`SELECT count(*)::int AS n FROM prompts WHERE organization_id = $1`, [orgId])).rows[0].n).toBe(before);
  });

  it("rejects agents from another organization", async () => {
    await expect(service.create(orgId, userId, { name: "foreign-agent", content: "x", experimentIds: [foreignAgent] })).rejects.toBeInstanceOf(PromptInvariantError);
  });

  it("numbers concurrent saves without gaps or duplicates", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "concurrent", content: "v1" });
    const saves = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => service.saveVersion(prompt.id, userId, { content: `contenido ${i}`, parentVersion: 1 })));
    expect(saves.every((s) => s.status === "fulfilled")).toBe(true);
    const numbers = (await service.detail(prompt.id)).versions.map((v) => v.version).sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("versions are immutable in the database", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "immutable", content: "original" });
    await expect(pool.query(`UPDATE prompt_versions SET content = 'editado' WHERE prompt_id = $1`, [prompt.id])).rejects.toThrow(/immutable/);
    expect((await service.detail(prompt.id)).versions[0]!.content).toBe("original");
  });

  it("moves tags with history, resolves by tag and removes them", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "tags", content: "uno" });
    await service.saveVersion(prompt.id, userId, { content: "dos" });
    await service.moveTag(prompt.id, userId, { tag: "dev", version: 1 }, true);
    await service.moveTag(prompt.id, userId, { tag: "dev", version: 2, reason: "better tone" }, true);
    expect((await service.resolve(prompt.id, "dev")).content).toBe("dos");
    const listed = (await service.list(orgId, { experimentId: undefined })).find((p) => p.id === prompt.id)!;
    expect(listed).toMatchObject({ latestVersion: 2, tags: { dev: 2 } });
    await service.moveTag(prompt.id, userId, { tag: "dev", version: null }, true);
    const { events, tags } = await service.detail(prompt.id);
    expect(tags).toEqual([]);
    expect(events.map((e) => [e.tag, e.fromVersion, e.toVersion])).toEqual([["dev", 2, null], ["dev", 1, 2], ["dev", null, 1]]);
  });

  it("environment tags are the organization's environments", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "env-tags", content: "uno" });
    await expect(service.moveTag(prompt.id, userId, { tag: "pro", version: 1 }, false)).rejects.toBeInstanceOf(PromptPromoteForbiddenError);
    await expect(service.moveTag(prompt.id, userId, { tag: "stable", version: 1 }, false)).resolves.toBeDefined();
  });

  it("archives without losing the history and filters by agent", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "archivable", content: "uno", experimentIds: [agentB] });
    expect((await service.list(orgId, { experimentId: agentB })).map((p) => p.id)).toContain(prompt.id);
    await service.update(prompt.id, { archived: true });
    expect((await service.list(orgId, { experimentId: agentB })).map((p) => p.id)).not.toContain(prompt.id);
    expect((await service.list(orgId, { experimentId: agentB, includeArchived: true })).map((p) => p.id)).toContain(prompt.id);
    expect((await service.detail(prompt.id)).versions).toHaveLength(1);
  });

  it("deleting an agent unlinks it without touching the prompt", async () => {
    const extra = (await identity.createExperiment(orgId, "temp", `temp-${stamp}`)).id;
    const { prompt } = await service.create(orgId, userId, { name: "unlink", content: "uno", experimentIds: [extra, agentA] });
    await pool.query(`DELETE FROM experiments WHERE id = $1`, [extra]);
    expect((await service.get(prompt.id)).experimentIds).toEqual([agentA]);
  });

  it("role permissions: technical writes, promotes and approves, business reads and approves, governance only reads", async () => {
    const { rows } = await pool.query<{ role_name: string; permission: string }>(`SELECT role_name, permission FROM role_permissions WHERE permission LIKE 'prompt:%' ORDER BY 1, 2`);
    const by = (role: string) => rows.filter((r) => r.role_name === role).map((r) => r.permission);
    // `prompt:approve` llegó con las aprobaciones (migración 038, ADR-076): lo tienen los dos perfiles de trabajo, no org_admin
    expect(by("technical")).toEqual(["prompt:approve", "prompt:promote", "prompt:read", "prompt:write"]);
    expect(by("org_admin")).toEqual(["prompt:promote", "prompt:read", "prompt:write"]);
    expect(by("business")).toEqual(["prompt:approve", "prompt:read"]);
    expect(by("governance")).toEqual(["prompt:read"]);
  });

  it("serves the prompt to the agents it belongs to, by tag or version, and to nobody else", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "resolve-me", content: "hola", experimentIds: [agentA] });
    await service.moveTag(prompt.id, userId, { tag: "pro", version: 1 }, true);
    const resolved = await service.resolveForAgent(agentA, orgId, "resolve-me", { tag: "pro" });
    expect(resolved).toMatchObject({ tag: "pro", version: { version: 1, content: "hola" } });
    await expect(service.resolveForAgent(agentB, orgId, "resolve-me", { tag: "pro" })).rejects.toBeInstanceOf(PromptNotFoundError);
    await expect(service.resolveForAgent(agentA, otherOrgId, "resolve-me", { tag: "pro" })).rejects.toBeInstanceOf(PromptNotFoundError);
  });

  it("keeps one row per (agent, environment, tag, version) and refreshes it on every report", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "usage-rows", content: "uno", experimentIds: [agentA] });
    await service.saveVersion(prompt.id, userId, { content: "dos" });
    const report = (version: number) => service.recordUsage(agentA, orgId, "pro", [{ name: "usage-rows", tag: "pro", version }]);
    expect(await report(1)).toBe(1);
    const first = (await service.detail(prompt.id)).usage;
    expect(first).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await report(1);
    const second = (await service.detail(prompt.id)).usage;
    expect(second).toHaveLength(1);
    expect(Date.parse(second[0]!.lastSeenAt)).toBeGreaterThan(Date.parse(first[0]!.lastSeenAt));
    expect(second[0]!.firstSeenAt).toBe(first[0]!.firstSeenAt);
    // durante una actualización escalonada se ven las dos versiones a la vez
    await report(2);
    expect((await service.detail(prompt.id)).usage.map((u) => u.version).sort()).toEqual([1, 2]);
  });

  it("forgets reports older than a week and drops usage together with the agent", async () => {
    const extra = (await identity.createExperiment(orgId, "usage-agent", `usage-agent-${stamp}`)).id;
    const { prompt } = await service.create(orgId, userId, { name: "usage-old", content: "uno", experimentIds: [agentA, extra] });
    await service.recordUsage(agentA, orgId, "dev", [{ name: "usage-old", tag: "dev", version: 1 }]);
    await service.recordUsage(extra, orgId, "dev", [{ name: "usage-old", tag: "dev", version: 1 }]);
    await pool.query(`UPDATE prompt_usage SET last_seen_at = now() - interval '8 days' WHERE prompt_id = $1 AND experiment_id = $2`, [prompt.id, agentA]);
    expect((await service.detail(prompt.id)).usage.map((u) => u.experimentId)).toEqual([extra]);
    await pool.query(`DELETE FROM experiments WHERE id = $1`, [extra]);
    expect((await service.detail(prompt.id)).usage).toEqual([]);
  });

  it("override tokens (ADR-071): bound to an agent, counted when presented, expiring, and stored only as a hash", async () => {
    const repo = new PostgresPromptRepository(pool);
    const { prompt } = await service.create(orgId, userId, { name: "override-me", content: "uno", experimentIds: [agentA] });
    const token = "mto_integration_token_integration_token";
    await repo.createOverride({ tokenHash: hashOverrideToken(token), experimentId: agentA, promptId: prompt.id, version: 1, userId, ttlSeconds: 60 });

    expect(await repo.overrideUses(hashOverrideToken(token))).toBe(0);
    expect(await repo.consumeOverride(hashOverrideToken(token), agentB)).toBeNull(); // another agent
    expect(await repo.consumeOverride(hashOverrideToken("mto_other_other_other_other"), agentA)).toBeNull(); // unknown token
    expect(await repo.consumeOverride(hashOverrideToken(token), agentA)).toEqual({ promptId: prompt.id, version: 1 });
    expect(await repo.consumeOverride(hashOverrideToken(token), agentA)).toEqual({ promptId: prompt.id, version: 1 }); // a request may compile several times
    expect(await repo.overrideUses(hashOverrideToken(token))).toBe(2);

    const stored = await pool.query<{ token_hash: string }>("SELECT token_hash FROM prompt_overrides WHERE prompt_id = $1", [prompt.id]);
    expect(stored.rows.map((r) => r.token_hash)).toEqual([hashOverrideToken(token)]);
    expect(JSON.stringify(stored.rows)).not.toContain(token);

    await pool.query("UPDATE prompt_overrides SET expires_at = now() - interval '1 second' WHERE prompt_id = $1", [prompt.id]);
    expect(await repo.consumeOverride(hashOverrideToken(token), agentA)).toBeNull(); // expired
    expect(await repo.overrideUses(hashOverrideToken(token))).toBe(2); // and the expired attempt was not counted
  });

  it("override tokens disappear with their prompt", async () => {
    const repo = new PostgresPromptRepository(pool);
    const { prompt } = await service.create(orgId, userId, { name: "override-cascade", content: "uno", experimentIds: [agentA] });
    await repo.createOverride({ tokenHash: hashOverrideToken("mto_cascade_cascade_cascade_cascade"), experimentId: agentA, promptId: prompt.id, version: 1, userId, ttlSeconds: 60 });
    await pool.query("DELETE FROM prompts WHERE id = $1", [prompt.id]);
    expect((await pool.query("SELECT 1 FROM prompt_overrides WHERE token_hash = $1", [hashOverrideToken("mto_cascade_cascade_cascade_cascade")])).rowCount).toBe(0);
  });

  it("drafts (ADR-072): numbered, hidden from the latest version, never reuse a discarded number, and the trigger keeps published ones immutable", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "drafts-pg", content: "uno", experimentIds: [agentA] });
    const draft = await service.saveVersion(prompt.id, userId, { content: "dos", draft: true, origin: { traceIds: ["ab".repeat(16)], cause: "429", rationale: "why" } });
    expect(draft).toMatchObject({ version: 2, status: "draft", publishedAt: null });
    expect(draft.origin).toEqual({ kind: "fix", traceIds: ["ab".repeat(16)], cause: "429", rationale: "why" });
    expect((await service.list(orgId)).find((p) => p.id === prompt.id)!.latestVersion).toBe(1);

    await service.discardDraft(prompt.id, 2);
    const next = await service.saveVersion(prompt.id, userId, { content: "tres" });
    expect(next.version).toBe(3); // the counter does not go back
    expect((await service.detail(prompt.id)).versions.map((v) => v.version)).toEqual([3, 1]);

    await expect(pool.query("UPDATE prompt_versions SET status = 'draft' WHERE prompt_id = $1 AND version = 3", [prompt.id])).rejects.toThrow(/cannot go back to draft/);
    await expect(pool.query("UPDATE prompt_versions SET content = 'otra' WHERE prompt_id = $1 AND version = 3", [prompt.id])).rejects.toThrow(/immutable/);
  });

  it("publishes a draft and then it can take tags", async () => {
    const { prompt } = await service.create(orgId, userId, { name: "drafts-publish", content: "uno", experimentIds: [agentA] });
    await service.saveVersion(prompt.id, userId, { content: "dos", draft: true });
    await expect(service.moveTag(prompt.id, userId, { tag: "stable", version: 2 }, true)).rejects.toThrow(/draft/);
    await service.publishDraft(prompt.id, 2);
    await expect(service.moveTag(prompt.id, userId, { tag: "stable", version: 2 }, true)).resolves.toMatchObject({ toVersion: 2 });
    expect((await service.list(orgId)).find((p) => p.id === prompt.id)!.latestVersion).toBe(2);
    await expect(service.discardDraft(prompt.id, 2)).rejects.toBeInstanceOf(PromptInvariantError); // published: never deleted
  });

  it("fragments (ADR-073): includes are pinned in the database, immutable, and found back by name through the latest published version", async () => {
    const repo = new PostgresPromptRepository(pool);
    const tone = (await service.create(orgId, userId, { name: "frag-tone", kind: "fragment", content: "Sé amable." })).prompt;
    expect(tone.kind).toBe("fragment");
    await service.moveTag(tone.id, userId, { tag: "pro", version: 1 }, true);

    const a = await service.create(orgId, userId, { name: "frag-user-a", content: "Hola.\n{{> frag-tone@pro}}", experimentIds: [agentA] });
    const b = await service.create(orgId, userId, { name: "frag-user-b", content: "{{> frag-tone@1}}", experimentIds: [agentA] });
    const c = await service.create(orgId, userId, { name: "frag-user-c", content: "Sin inclusiones." });

    const stored = (await service.detail(a.prompt.id)).versions[0]!;
    expect(stored).toMatchObject({ content: "Hola.\nSé amable.", source: "Hola.\n{{> frag-tone@pro}}", includes: [{ name: "frag-tone", ref: "pro", version: 1 }] });
    expect((await service.detail(c.prompt.id)).versions[0]).toMatchObject({ source: null, includes: [] });
    await expect(pool.query("UPDATE prompt_versions SET source = 'otra' WHERE prompt_id = $1", [a.prompt.id])).rejects.toThrow(/immutable/);
    await expect(pool.query("UPDATE prompt_versions SET includes = '[]' WHERE prompt_id = $1", [a.prompt.id])).rejects.toThrow(/immutable/);

    expect((await repo.usedBy(orgId, "frag-tone")).map((u) => u.name)).toEqual(["frag-user-a", "frag-user-b"]);

    // a prompt stops using the fragment in its latest version: it no longer counts, even if an older version did
    await service.saveVersion(b.prompt.id, userId, { content: "Ya sin fragmento." });
    expect((await repo.usedBy(orgId, "frag-tone")).map((u) => u.name)).toEqual(["frag-user-a"]);

    // the fragment moves: the tag-based user is behind and rebuilds as a draft; the number-based one was never behind
    await service.saveVersion(tone.id, userId, { content: "Sé formal." });
    await service.moveTag(tone.id, userId, { tag: "pro", version: 2 }, true);
    expect((await service.detail(tone.id)).usedBy).toEqual([{ promptId: a.prompt.id, name: "frag-user-a", version: 1, outdated: true }]);
    const draft = await service.rebuild(a.prompt.id, userId);
    expect(draft).toMatchObject({ status: "draft", content: "Hola.\nSé formal.", includes: [{ name: "frag-tone", ref: "pro", version: 2 }] });

    // an archived dependent stops being listed
    await service.update(a.prompt.id, { archived: true });
    expect((await repo.usedBy(orgId, "frag-tone"))).toEqual([]);
  });
});
