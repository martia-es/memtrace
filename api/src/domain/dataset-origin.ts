/** Origen de un item de dataset (ADR-111): se deriva de claves reservadas de `metadata` que solo escribe el servidor. */

export const RESERVED_METADATA_KEYS = ["promotedFrom", "generatedFrom"] as const;

export type DatasetItemOrigin =
  | { kind: "real"; traceId: string }
  | { kind: "synthetic"; model: string }
  | { kind: "manual" };

export interface GeneratedFrom {
  model: string;
  generatedBy: string;
  generatedAt: string;
  /** items de los que partió la generación (su identidad estable entre versiones) */
  seedItemIds: string[];
}

export function originOf(metadata: Record<string, unknown> | null): DatasetItemOrigin {
  const promoted = metadata?.promotedFrom as { traceId?: unknown } | undefined;
  if (typeof promoted?.traceId === "string") return { kind: "real", traceId: promoted.traceId };
  const generated = metadata?.generatedFrom as { model?: unknown } | undefined;
  if (typeof generated?.model === "string") return { kind: "synthetic", model: generated.model };
  return { kind: "manual" };
}

/** Lo que manda un cliente nunca puede declarar el origen de un item. */
export function withoutReservedKeys(metadata: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!metadata) return metadata;
  const rest = { ...metadata };
  for (const key of RESERVED_METADATA_KEYS) delete rest[key];
  return rest;
}
