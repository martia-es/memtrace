/** Filtros por cifras del listado de conversaciones: los campos y operadores son cerrados, como en la API. */

export const METRIC_FIELDS = ["latency", "tokens", "cost", "turns", "errors"] as const;
export type MetricField = (typeof METRIC_FIELDS)[number];
export const FILTER_OPERATORS = ["gt", "gte", "lt", "lte", "eq", "neq"] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export interface MetricFilter {
  field: MetricField;
  op: FilterOperator;
  /** en la unidad que la API espera: `latency` en milisegundos, `cost` en USD */
  value: number;
}

/** Lo que la persona escribe va en segundos; la API trabaja en milisegundos. */
export const FIELD_UNIT_FACTOR: Record<MetricField, number> = { latency: 1000, tokens: 1, cost: 1, turns: 1, errors: 1 };
export const OPERATOR_SYMBOL: Record<FilterOperator, string> = { gt: ">", gte: "≥", lt: "<", lte: "≤", eq: "=", neq: "≠" };

const isField = (v: string): v is MetricField => (METRIC_FIELDS as readonly string[]).includes(v);
const isOperator = (v: string): v is FilterOperator => (FILTER_OPERATORS as readonly string[]).includes(v);

/** `latency:gt:5000,cost:lte:0.01` → filtros; lo que no es válido se descarta (la URL la puede editar cualquiera). */
export function parseMetricFilters(raw: string | undefined): MetricFilter[] {
  if (!raw) return [];
  const out: MetricFilter[] = [];
  for (const part of raw.split(",")) {
    const [field, op, value, ...rest] = part.trim().split(":");
    const n = Number(value);
    if (!field || !op || !value || rest.length || !isField(field) || !isOperator(op) || !Number.isFinite(n) || n < 0) continue;
    out.push({ field, op, value: n });
  }
  return out.slice(0, 8);
}

export function formatMetricFilters(filters: MetricFilter[]): string | undefined {
  return filters.length ? filters.map((f) => `${f.field}:${f.op}:${f.value}`).join(",") : undefined;
}

/** El valor tecleado (en la unidad de la persona) pasado a la unidad de la API; `undefined` si no es un número válido. */
export function toApiValue(field: MetricField, typed: string): number | undefined {
  const n = Number(typed.replace(",", "."));
  if (typed.trim() === "" || !Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n * FIELD_UNIT_FACTOR[field] * 1e9) / 1e9;
}

export const fromApiValue = (field: MetricField, value: number): number => value / FIELD_UNIT_FACTOR[field];

/** El panel lateral edita solo estos campos, como «mínimo» (`gte`) y «máximo» (`lte`). */
export const RANGE_FIELDS = ["latency", "tokens", "cost", "turns"] as const;
export type RangeField = (typeof RANGE_FIELDS)[number];
export type RangeBound = "gte" | "lte";

/** Posición del filtro que muestra la casilla `campo + extremo` del panel (el primero); `-1` si no hay. */
export const boundIndex = (filters: MetricFilter[], field: MetricField, op: FilterOperator): number => filters.findIndex((f) => f.field === field && f.op === op);

export function withBound(filters: MetricFilter[], field: RangeField, op: RangeBound, value: number | undefined): MetricFilter[] {
  const i = boundIndex(filters, field, op);
  const rest = filters.filter((_, j) => j !== i);
  return value === undefined ? rest : [...rest, { field, op, value }];
}

/** Los filtros que ninguna casilla del panel muestra (llegan por un enlace): se pintan como chips para poder quitarlos. */
export function filtersWithoutField(filters: MetricFilter[]): MetricFilter[] {
  return filters.filter((f, i) => !((f.op === "gte" || f.op === "lte") && (RANGE_FIELDS as readonly string[]).includes(f.field) && boundIndex(filters, f.field, f.op) === i));
}

export const SORT_KEYS = ["recent", ...METRIC_FIELDS] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const SEARCH_SCOPES = ["any", "input", "output", "error"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];
export const isSortKey = (v: string | undefined): v is SortKey => !!v && (SORT_KEYS as readonly string[]).includes(v);
export const isSearchScope = (v: string | undefined): v is SearchScope => !!v && (SEARCH_SCOPES as readonly string[]).includes(v);

/** Columnas opcionales de la tabla de conversaciones (las dos primeras, casilla y turnos/entrada, siempre se ven). */
export const OPTIONAL_COLUMNS = ["output", "conversation", "error", "activity", "latency", "tokens", "cost", "status", "prompt", "harness", "note", "feedback"] as const;
export type OptionalColumn = (typeof OPTIONAL_COLUMNS)[number];

export function parseHiddenColumns(raw: string | null): Set<OptionalColumn> {
  try {
    const list = JSON.parse(raw ?? "[]") as unknown;
    return new Set(Array.isArray(list) ? list.filter((c): c is OptionalColumn => (OPTIONAL_COLUMNS as readonly unknown[]).includes(c)) : []);
  } catch {
    return new Set();
  }
}
