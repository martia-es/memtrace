import { MAX_EXPORT_RANGE_DAYS } from "./data-export";
import { ValidationError } from "./errors";

/** Descarga del registro de auditoría (ADR-084): un rango [from, to) de como mucho 31 días, ambos obligatorios. */
export function parseAuditExportRange(input: { from: unknown; to: unknown }): { from: Date; to: Date } {
  const fields: Record<string, string> = {};
  const parse = (value: unknown, name: string): Date | null => {
    const d = typeof value === "string" && value ? new Date(value) : null;
    if (!d || Number.isNaN(d.getTime())) {
      fields[name] = "Required, as an ISO 8601 date";
      return null;
    }
    return d;
  };
  const from = parse(input.from, "from");
  const to = parse(input.to, "to");
  if (from && to) {
    if (to.getTime() <= from.getTime()) fields.to = "Must be after `from`";
    else if (to.getTime() - from.getTime() > MAX_EXPORT_RANGE_DAYS * 86_400_000) fields.to = `The range can be at most ${MAX_EXPORT_RANGE_DAYS} days`;
  }
  if (Object.keys(fields).length > 0 || !from || !to) throw new ValidationError("Invalid export request", fields);
  return { from, to };
}

export function auditExportFilename(from: Date, to: Date): string {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return `audit-${day(from)}_${day(to)}.jsonl`;
}
