/** Filtros, orden y ámbito de búsqueda del listado de conversaciones (cerrados: nunca SQL libre de la persona). */

/** Cifras por conversación por las que se filtra y ordena; todas se agregan en el almacén. */
export const CONVERSATION_METRICS = ["turns", "latency", "tokens", "cost", "errors"] as const;
export type ConversationMetric = (typeof CONVERSATION_METRICS)[number];

export const FILTER_OPERATORS = ["eq", "neq", "gt", "gte", "lt", "lte"] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

/** `latency` va en milisegundos (suma de las duraciones de los turnos), `cost` en USD. */
export interface ConversationMetricFilter {
  field: ConversationMetric;
  op: FilterOperator;
  value: number;
}

export const CONVERSATION_SORTS = ["recent", ...CONVERSATION_METRICS] as const;
export type ConversationSort = (typeof CONVERSATION_SORTS)[number];

/** Dónde se busca el texto: en cualquier contenido capturado, solo en la entrada, solo en la salida o en los errores. */
export const SEARCH_SCOPES = ["any", "input", "output", "error"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

export const MAX_METRIC_FILTERS = 8;

const isMetric = (v: string): v is ConversationMetric => (CONVERSATION_METRICS as readonly string[]).includes(v);
const isOperator = (v: string): v is FilterOperator => (FILTER_OPERATORS as readonly string[]).includes(v);

/**
 * `latency:gt:5000,cost:lte:0.01` → filtros. Lanza `Error` con el motivo si algo no es válido,
 * para que el borde HTTP lo convierta en 400.
 */
export function parseMetricFilters(raw: string): ConversationMetricFilter[] {
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length > MAX_METRIC_FILTERS) throw new Error(`At most ${MAX_METRIC_FILTERS} filters`);
  return parts.map((part) => {
    const [field, op, value, ...rest] = part.split(":");
    if (!field || !op || value === undefined || rest.length > 0) throw new Error(`Filter "${part}" must be field:operator:value`);
    if (!isMetric(field)) throw new Error(`Unknown filter field "${field}"`);
    if (!isOperator(op)) throw new Error(`Unknown operator "${op}"`);
    const n = Number(value);
    if (value.trim() === "" || !Number.isFinite(n) || n < 0) throw new Error(`Filter "${part}" needs a non-negative number`);
    return { field, op, value: n };
  });
}

/** Inverso de `parseMetricFilters` (lo usa el dashboard para la URL). */
export function formatMetricFilters(filters: ConversationMetricFilter[]): string {
  return filters.map((f) => `${f.field}:${f.op}:${f.value}`).join(",");
}
