import { randomUUID } from "node:crypto";
import { withManifest } from "@/application/export-manifest";
import type { AuditRepository } from "@/application/ports/audit-repository";
import { auditExportFilename, parseAuditExportRange } from "@/domain/audit-export";
import { MAX_EXPORT_ROWS } from "@/domain/data-export";
import { ExportTooLargeError } from "@/domain/errors";
import { VIEW_DEDUPE_SECONDS, validateMetadata, type AuditEntry, type AuditEntryInput, type AuditFilter } from "@/domain/audit";

const DEFAULT_PAGE = 50;
const MAX_PAGE = 200;
const SCAN_PAGE = 1000;

/** Quién hizo qué (ADR-084). La autorización de lectura (`audit:read`) la decide la ruta. */
export class AuditService {
  constructor(private readonly repo: AuditRepository) {}

  /** Registra o falla: para lo que no debe ocurrir sin dejar rastro (exportar datos). */
  async record(entry: AuditEntryInput): Promise<void> {
    await this.repo.append({ ...entry, metadata: validateMetadata(entry.metadata) });
  }

  /**
   * Una apertura de contenido (traza, conversación): una sola entrada por persona y objetivo en cinco minutos, y sin romper la
   * petición si falla el registro (se deja en el log del servidor).
   */
  async recordView(entry: AuditEntryInput): Promise<void> {
    try {
      await this.repo.append({ ...entry, metadata: validateMetadata(entry.metadata) }, VIEW_DEDUPE_SECONDS);
    } catch (error) {
      console.error(`[audit] could not record ${entry.action}:`, error);
    }
  }

  /**
   * Registra sin romper la petición: una lectura de contenido no se bloquea porque falle el registro, pero el fallo
   * queda en el log del servidor y no se traga en silencio.
   */
  async recordBestEffort(entry: AuditEntryInput): Promise<void> {
    try {
      await this.record(entry);
    } catch (error) {
      console.error(`[audit] could not record ${entry.action}:`, error);
    }
  }

  list(organizationId: string, filter: AuditFilter, options: { limit?: number; cursor?: string } = {}): Promise<{ items: AuditEntry[]; nextCursor: string | null }> {
    const limit = Math.min(Math.max(options.limit ?? DEFAULT_PAGE, 1), MAX_PAGE);
    return this.repo.list(organizationId, filter, limit, options.cursor);
  }

  /** Valida el rango y cuenta, sin registrar nada: lo usa la pantalla antes de ofrecer la descarga. */
  async previewExport(organizationId: string, input: { from: unknown; to: unknown }): Promise<{ rows: number; maxRows: number }> {
    const { from, to } = parseAuditExportRange(input);
    const { rows } = await this.repo.snapshot(organizationId, from, to);
    if (rows > MAX_EXPORT_ROWS) throw new ExportTooLargeError(rows, MAX_EXPORT_ROWS);
    return { rows, maxRows: MAX_EXPORT_ROWS };
  }

  /** Descarga del registro: se apunta ANTES de leer (si no se puede, no sale) y al terminar queda el comprobante. */
  async startExport(input: { organizationId: string; actor: { userId: string; email: string }; from: unknown; to: unknown }) {
    const { from, to } = parseAuditExportRange(input);
    const { rows, maxId } = await this.repo.snapshot(input.organizationId, from, to);
    if (rows > MAX_EXPORT_ROWS) throw new ExportTooLargeError(rows, MAX_EXPORT_ROWS);
    const exportId = randomUUID();
    const who = { organizationId: input.organizationId, experimentId: null, actorUserId: input.actor.userId, actorLabel: input.actor.email };
    await this.record({ ...who, action: "audit.export", targetType: "export", targetId: exportId, metadata: { from: from.toISOString(), to: to.toISOString(), rows } });
    const lines = withManifest(this.lines(input.organizationId, from, to, maxId), this, who, exportId, { kind: "audit", from, to });
    return { exportId, filename: auditExportFilename(from, to), rows, lines };
  }

  private async *lines(organizationId: string, from: Date, to: Date, maxId: string): AsyncIterable<string> {
    let afterId = "0";
    for (;;) {
      const page = await this.repo.scan(organizationId, { from, to, afterId, maxId }, SCAN_PAGE);
      for (const entry of page) yield JSON.stringify(entry);
      if (page.length < SCAN_PAGE) return;
      afterId = page[page.length - 1]!.id;
    }
  }

  purgeOlderThan(cutoff: Date): Promise<number> {
    return this.repo.purgeOlderThan(cutoff);
  }
}
