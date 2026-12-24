import type { AuditEntry, AuditEntryInput, AuditFilter } from "@/domain/audit";

/** Registro de auditoría en PostgreSQL (ADR-084). Solo se añade: no hay actualizar ni borrar entradas sueltas. */
export interface AuditRepository {
  /** Añade la entrada. Con `dedupeWithinSeconds`, no si el mismo actor ya hizo lo mismo sobre el mismo objetivo en ese margen. */
  append(entry: AuditEntryInput, dedupeWithinSeconds?: number): Promise<void>;
  /** Más recientes primero. `cursor` es el id de la última entrada de la página anterior. */
  list(organizationId: string, filter: AuditFilter, limit: number, cursor?: string): Promise<{ items: AuditEntry[]; nextCursor: string | null }>;
  /** Cuántas entradas hay en [from, to) y el id más alto: la foto que se descarga, para que no crezca mientras sale. */
  snapshot(organizationId: string, from: Date, to: Date): Promise<{ rows: number; maxId: string }>;
  /** Entradas de la foto en orden de llegada (de antigua a nueva), a partir de `afterId` sin incluirlo. */
  scan(organizationId: string, range: { from: Date; to: Date; afterId: string; maxId: string }, limit: number): Promise<AuditEntry[]>;
  /** Purga por antigüedad (no por entrada). Devuelve cuántas borró. */
  purgeOlderThan(cutoff: Date): Promise<number>;
}
