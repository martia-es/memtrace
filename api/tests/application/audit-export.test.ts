import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AuditService } from "@/application/audit-service";
import { findManifest } from "@/application/export-manifest";
import type { AuditRepository } from "@/application/ports/audit-repository";
import type { AuditEntry, AuditEntryInput } from "@/domain/audit";
import { ValidationError } from "@/domain/errors";

/** Repositorio en memoria con el mismo contrato de foto y recorrido que el de PostgreSQL. */
function memory() {
  const all: AuditEntry[] = [];
  const append = async (e: AuditEntryInput) => {
    all.push({ ...e, id: String(all.length + 1), at: new Date().toISOString() });
  };
  const inRange = (org: string, from: Date, to: Date) => all.filter((e) => e.organizationId === org && new Date(e.at) >= from && new Date(e.at) < to);
  const repo: AuditRepository = {
    append,
    list: async (org, filter) => ({ items: all.filter((e) => e.organizationId === org && e.action === filter.action && e.targetId === filter.targetId), nextCursor: null }),
    snapshot: async (org, from, to) => {
      const rows = inRange(org, from, to);
      return { rows: rows.length, maxId: rows.at(-1)?.id ?? "0" };
    },
    scan: async (org, r, limit) => inRange(org, r.from, r.to).filter((e) => Number(e.id) > Number(r.afterId) && Number(e.id) <= Number(r.maxId)).slice(0, limit),
    purgeOlderThan: async () => 0,
  };
  return { all, append, service: new AuditService(repo) };
}

const entry = (organizationId: string, targetId: string): AuditEntryInput => ({ organizationId, experimentId: null, actorUserId: "u1", actorLabel: "ana@example.com", action: "trace.view", targetType: "trace", targetId, metadata: {} });
const day = 86_400_000;
const range = () => ({ from: new Date(Date.now() - day).toISOString(), to: new Date(Date.now() + day).toISOString() });
const actor = { userId: "u1", email: "ana@example.com" };

describe("audit log export (ADR-084)", () => {
  it("streams only that organization, oldest first, across pages, and the manifest matches the file", async () => {
    const { append, service } = memory();
    for (let i = 0; i < 2500; i++) await append(entry("org1", `t${i}`));
    await append(entry("org2", "secret"));
    const started = await service.startExport({ organizationId: "org1", actor, ...range() });
    let file = "";
    for await (const line of started.lines) file += `${line}\n`;
    const lines = file.trimEnd().split("\n").map((l) => JSON.parse(l) as AuditEntry);
    expect(lines).toHaveLength(2500);
    expect(lines[0]!.targetId).toBe("t0");
    expect(lines.every((l) => l.organizationId === "org1")).toBe(true);

    const manifest = await findManifest(service, "org1", started.exportId);
    expect(manifest).toMatchObject({ kind: "audit", records: 2500, sha256: createHash("sha256").update(file).digest("hex"), exportedBy: "ana@example.com" });
    expect(await findManifest(service, "org2", started.exportId)).toBeNull();
  });

  it("records nothing on a preview and rejects ranges over 31 days", async () => {
    const { all, service } = memory();
    expect(await service.previewExport("org1", range())).toMatchObject({ rows: 0 });
    await expect(service.startExport({ organizationId: "org1", actor, from: "2026-10-01", to: "2026-11-05" })).rejects.toBeInstanceOf(ValidationError);
    expect(all).toEqual([]);
  });
});
