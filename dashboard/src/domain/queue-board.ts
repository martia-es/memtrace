import type { QueueResultItemDto } from "@contract";

/** Columnas del tablero de una cola, en el orden en que avanza el trabajo. */
export const BOARD_COLUMNS = ["to_review", "decide", "ready", "reviewed", "in_dataset", "unreviewable"] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

/** La columna sale del estado real del item: nadie mueve tarjetas a mano. */
export function columnOf(row: QueueResultItemDto): BoardColumn {
  if (row.status === "skipped") return "unreviewable";
  // faltan revisiones: sigue pendiente aunque la traza ya esté en un dataset por otra vía
  if (row.status === "pending") return "to_review";
  if (row.promotedTo.length) return "in_dataset";
  if (row.needsResolution) return "decide";
  // un item de run no se puede añadir a un dataset desde la cola (ADR-050)
  return row.targetType === "trace" && row.traceId ? "ready" : "reviewed";
}

export function groupByColumn(rows: QueueResultItemDto[]): Record<BoardColumn, QueueResultItemDto[]> {
  const groups = Object.fromEntries(BOARD_COLUMNS.map((c) => [c, [] as QueueResultItemDto[]])) as Record<BoardColumn, QueueResultItemDto[]>;
  for (const row of rows) groups[columnOf(row)].push(row);
  return groups;
}

/** Revisores de la cola que ya han respondido algo en el item. */
export function reviewedBy(row: QueueResultItemDto): string[] {
  return [...new Set(row.criteria.flatMap((c) => c.labels.filter((l) => l.isReviewer).map((l) => l.userId)))];
}

/** ¿Me falta a mí revisarlo? Solo si estoy en la lista de revisores y aún no he respondido. */
export function isMyTurn(row: QueueResultItemDto, userId: string | null, reviewerIds: string[]): boolean {
  return columnOf(row) === "to_review" && !!userId && reviewerIds.includes(userId) && !reviewedBy(row).includes(userId);
}

/** Algo que hacer en el item: revisarlo yo, decidir un desacuerdo o añadirlo a un dataset. */
export function needsMe(row: QueueResultItemDto, userId: string | null, reviewerIds: string[]): boolean {
  const column = columnOf(row);
  return column === "decide" || column === "ready" || isMyTurn(row, userId, reviewerIds);
}
