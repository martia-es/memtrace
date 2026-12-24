import { createHash } from "node:crypto";
import type { AuditService } from "@/application/audit-service";
import type { AuditEntryInput } from "@/domain/audit";

/** Comprobante de una descarga (ADR-084): con él se sabe que el fichero llegó completo y sin cambios. No es una firma. */
export interface ExportManifest {
  exportId: string;
  kind: string;
  from: string;
  to: string;
  records: number;
  /** SHA-256 en hexadecimal de los bytes del fichero (cada línea acabada en `\n`) */
  sha256: string;
  exportedBy: string;
  exportedAt: string;
  completedAt: string;
}

/**
 * Pasa las líneas tal cual y, solo si salen TODAS, deja en el registro el nº de registros y la huella. Una descarga cortada
 * no llega al final y por tanto no tiene comprobante.
 */
export async function* withManifest(
  lines: AsyncIterable<string>,
  audit: AuditService,
  entry: Omit<AuditEntryInput, "action" | "targetType" | "targetId" | "metadata">,
  exportId: string,
  request: { kind: string; from: Date; to: Date },
): AsyncIterable<string> {
  const exportedAt = new Date().toISOString();
  const hash = createHash("sha256");
  let records = 0;
  for await (const line of lines) {
    hash.update(`${line}\n`);
    records++;
    yield line;
  }
  await audit.recordBestEffort({
    ...entry,
    action: "export.completed",
    targetType: "export",
    targetId: exportId,
    metadata: { kind: request.kind, from: request.from.toISOString(), to: request.to.toISOString(), records, sha256: hash.digest("hex"), exportedAt },
  });
}

/** El comprobante de una descarga de esta organización, o null si no existe o no llegó a terminar. */
export async function findManifest(audit: AuditService, organizationId: string, exportId: string): Promise<(ExportManifest & { experimentId: string | null }) | null> {
  const { items } = await audit.list(organizationId, { action: "export.completed", targetId: exportId }, { limit: 1 });
  const entry = items[0];
  if (!entry) return null;
  const m = entry.metadata as Pick<ExportManifest, "kind" | "from" | "to" | "records" | "sha256" | "exportedAt">;
  return { exportId, ...m, exportedBy: entry.actorLabel, completedAt: entry.at, experimentId: entry.experimentId };
}
