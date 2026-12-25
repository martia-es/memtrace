/**
 * Tablero de tarjetas (backlog F12): una custom chart que no agrega, lista. Cada tarjeta es una conversación, un paso o un
 * sandbox, y las columnas salen de un campo. Lo que se ve en la tarjeta lo elige la persona.
 */
export const BOARD_SOURCES = ["conversations", "spans", "sandboxes"] as const;
export type BoardSource = (typeof BOARD_SOURCES)[number];

/** Campos fijos por los que agrupar; además vale `attribute:<clave>`. */
export const BOARD_COLUMN_FIELDS = ["status", "model", "user", "service"] as const;
export const ATTRIBUTE_PREFIX = "attribute:";

export const BOARD_CARD_FIELDS = ["duration", "cost", "tokens", "model", "user", "service", "date"] as const;
export type BoardCardField = (typeof BOARD_CARD_FIELDS)[number];

export const BOARD_PAGE_SIZE = 20;
export const BOARD_MAX_COLUMNS = 8;
/** Columna que reúne los valores que no caben. */
export const BOARD_OTHER = "__other__";

export interface BoardConfig {
  source: BoardSource;
  columnBy: string;
  fields: BoardCardField[];
}

export function isBoardColumn(value: string): boolean {
  return (BOARD_COLUMN_FIELDS as readonly string[]).includes(value) || (value.startsWith(ATTRIBUTE_PREFIX) && value.length > ATTRIBUTE_PREFIX.length);
}

export interface BoardCardRecord {
  id: string;
  traceId: string | null;
  conversationId: string | null;
  name: string;
  service: string;
  startTimeUs: number;
  durationMs: number;
  status: string;
  model: string | null;
  userId: string | null;
  totalTokens: number;
  costUsd: number | null;
  inputRaw: string | null;
  chat: boolean;
}

export interface BoardColumnRecord {
  value: string;
  total: number;
  cards: BoardCardRecord[];
}
