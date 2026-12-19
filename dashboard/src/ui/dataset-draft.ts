import type { CommitDatasetChangesBody, DatasetItemDto } from "@contract";
import { t } from "./i18n";

/**
 * Borrador de edición de los items de un dataset (ADR-041): todo lo que la persona teclea, pega,
 * duplica o borra vive aquí hasta que pulsa "Publish", y entonces se envía como UNA sola versión.
 * Lógica pura (sin Vue) para poder testearla.
 */

export interface DraftRow {
  /** Clave estable de la fila en la UI (no cambia al publicar ni al reordenar). */
  key: string;
  /** Id de fila en la última versión del servidor; null si la fila es nueva. */
  id: string | null;
  input: string;
  expected: string;
  /** JSON de metadata, o "" si no hay. */
  metadata: string;
  removed: boolean;
  /** Texto original del servidor (solo filas existentes), para detectar ediciones reales. */
  original: { input: string; expected: string; metadata: string } | null;
}

export type RowState = "empty" | "new" | "modified" | "removed" | "clean";

let keySeq = 0;
const nextKey = () => `row-${++keySeq}`;

/** Valor del servidor → texto de celda. Los strings tal cual; el resto como JSON compacto. */
export function toCellText(value: unknown): string {
  if (value == null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

/**
 * Texto de celda → valor a guardar. Solo se interpreta como JSON si parece un objeto/array;
 * "4" o "true" se quedan como texto (una persona de negocio escribe texto, no tipos).
 */
export function parseCell(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      /* texto normal que empieza por { o [ */
    }
  }
  return text;
}

export function parseMetadata(text: string): Record<string, unknown> | null | "invalid" {
  if (!text.trim()) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : "invalid";
  } catch {
    return "invalid";
  }
}

export function rowFromItem(item: DatasetItemDto): DraftRow {
  const original = {
    input: toCellText(item.input),
    expected: toCellText(item.expectedOutput),
    metadata: item.metadata ? JSON.stringify(item.metadata) : "",
  };
  return { key: nextKey(), id: item.id, ...original, removed: false, original };
}

export function blankRow(seed: Partial<Pick<DraftRow, "input" | "expected" | "metadata">> = {}): DraftRow {
  return { key: nextKey(), id: null, input: "", expected: "", metadata: "", removed: false, original: null, ...seed };
}

export function rowsFromItems(items: DatasetItemDto[]): DraftRow[] {
  return [...items.map(rowFromItem), blankRow()];
}

export function rowState(row: DraftRow): RowState {
  if (row.id === null) return row.input.trim() || row.expected.trim() || row.metadata.trim() ? "new" : "empty";
  if (row.removed) return "removed";
  const o = row.original!;
  return row.input !== o.input || row.expected !== o.expected || row.metadata !== o.metadata ? "modified" : "clean";
}

/** Problema que impide publicar la fila, o null. */
export function rowProblem(row: DraftRow): string | null {
  const state = rowState(row);
  if (state === "empty" || state === "removed" || state === "clean") return null;
  if (!row.input.trim()) return t("dataset-draft.input_is_required");
  if (row.metadata.trim() && parseMetadata(row.metadata) === "invalid") return t("dataset-draft.metadata_must_be_a_json_object");
  return null;
}

export interface DraftSummary {
  added: number;
  edited: number;
  removed: number;
  problems: number;
}

export function summarize(rows: DraftRow[]): DraftSummary {
  const s: DraftSummary = { added: 0, edited: 0, removed: 0, problems: 0 };
  for (const row of rows) {
    const state = rowState(row);
    if (state === "new") s.added++;
    else if (state === "modified") s.edited++;
    else if (state === "removed") s.removed++;
    if (rowProblem(row)) s.problems++;
  }
  return s;
}

export const isDirty = (rows: DraftRow[]) => {
  const s = summarize(rows);
  return s.added + s.edited + s.removed > 0;
};

/** Misma regla que el servidor (ADR-041): altas o bajas → MAJOR, solo ediciones → MINOR. */
export function nextVersionLabel(current: { major: number; minor: number }, s: DraftSummary): string {
  return s.added > 0 || s.removed > 0 ? `v${current.major + 1}.0` : `v${current.major}.${current.minor + 1}`;
}

/** Cuerpo de `POST .../changes`. Solo incluye los campos que cambiaron en cada edición. */
export function buildCommit(rows: DraftRow[]): CommitDatasetChangesBody {
  const body: Required<CommitDatasetChangesBody> = { add: [], update: [], remove: [] };
  for (const row of rows) {
    const state = rowState(row);
    const metadata = parseMetadata(row.metadata);
    if (state === "new") {
      body.add.push({ input: parseCell(row.input), expectedOutput: row.expected.trim() ? parseCell(row.expected) : null, metadata: metadata === "invalid" ? null : metadata });
    } else if (state === "removed") {
      body.remove.push(row.id!);
    } else if (state === "modified") {
      const o = row.original!;
      body.update.push({
        id: row.id!,
        ...(row.input !== o.input && { input: parseCell(row.input) }),
        ...(row.expected !== o.expected && { expectedOutput: row.expected.trim() ? parseCell(row.expected) : null }),
        ...(row.metadata !== o.metadata && { metadata: metadata === "invalid" ? null : metadata }),
      });
    }
  }
  return body;
}

/** Interpreta texto pegado desde Excel/Sheets/CSV-TSV: filas por salto de línea, columnas por tabulador (respeta celdas entrecomilladas con saltos). */
export function parseClipboardGrid(text: string, delimiter = "\t"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * Pega una rejilla a partir de (rowIndex, col): rellena filas existentes (no borradas) y crea las
 * que falten. col 0 = input, 1 = expected. Devuelve las filas nuevas ya colocadas (siempre acaba en una fila en blanco).
 */
export function pasteGrid(rows: DraftRow[], rowIndex: number, col: 0 | 1, grid: string[][]): DraftRow[] {
  const out = rows.map((r) => ({ ...r }));
  grid.forEach((cells, dy) => {
    let target = out[rowIndex + dy];
    if (!target) {
      target = blankRow();
      out.push(target);
    }
    cells.forEach((value, dx) => {
      const c = col + dx;
      if (c === 0) target!.input = value;
      else if (c === 1) target!.expected = value;
    });
  });
  const last = out[out.length - 1];
  if (!last || rowState(last) !== "empty") out.push(blankRow());
  return out;
}

/** Separador de un .csv: coma o punto y coma (Excel en español guarda con `;`), según cuál aparece más en la primera línea (con empate, `;`). */
export function detectCsvDelimiter(text: string): string {
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (d: string) => header.split(d).length - 1;
  return count(";") > 0 && count(";") >= count(",") ? ";" : count("\t") > Math.max(count(","), count(";")) ? "\t" : ",";
}

const EXPECTED_HEADERS = new Set(["expected_output", "expected output", "expectedoutput", "expected", "output"]);

type NewItem = NonNullable<CommitDatasetChangesBody["add"]>[number];

/** Qué columna es el input y cuál el esperado en una rejilla (csv u hoja de Excel). */
export interface GridColumns {
  hasHeader: boolean;
  headers: string[];
  input: number;
  /** -1 = sin columna de esperado. */
  expected: number;
  /** -1 = sin columna `metadata`. */
  metadata: number;
}

/** Con cabecera (`input`, `expected_output`, `metadata`) se usan esas columnas; sin ella, la primera es el input y la segunda el esperado. */
export function guessColumns(grid: string[][]): GridColumns {
  const headers = (grid[0] ?? []).map((c) => c.trim());
  const head = headers.map((c) => c.toLowerCase());
  const inputAt = head.indexOf("input");
  const hasHeader = inputAt >= 0;
  return {
    hasHeader,
    headers,
    input: hasHeader ? inputAt : 0,
    expected: hasHeader ? head.findIndex((c) => EXPECTED_HEADERS.has(c)) : 1,
    metadata: hasHeader ? head.indexOf("metadata") : -1,
  };
}

/** Una rejilla → items para añadir. Las filas sin input se saltan (y se cuentan). */
export function itemsFromGrid(grid: string[][], columns: GridColumns = guessColumns(grid)): { add: NewItem[]; skipped: number } {
  const add: NewItem[] = [];
  let skipped = 0;
  for (const cells of grid.slice(columns.hasHeader ? 1 : 0)) {
    const inputText = cells[columns.input] ?? "";
    if (!inputText.trim()) {
      if (cells.some((c) => c.trim())) skipped++;
      continue;
    }
    const expected = columns.expected >= 0 ? (cells[columns.expected] ?? "") : "";
    const metadata = columns.metadata >= 0 ? parseMetadata(cells[columns.metadata] ?? "") : null;
    add.push({ input: parseCell(inputText), expectedOutput: expected.trim() ? parseCell(expected) : null, metadata: metadata === "invalid" ? null : metadata });
  }
  return { add, skipped };
}

/** Un .csv/.tsv → items para crear un dataset. */
export function itemsFromCsv(text: string): { add: NewItem[]; skipped: number } {
  return itemsFromGrid(parseClipboardGrid(text.replace(/^\uFEFF/, "").replace(/\r?\n$/, ""), detectCsvDelimiter(text)));
}

/** Un valor suelto de una línea JSON → item: texto tal cual, objeto/array/número como JSON. */
const JSONL_EXPECTED_KEYS = ["expected_output", "expectedOutput", "expected", "output"];

/**
 * Un .jsonl (un objeto JSON por línea) → items. Cada objeto usa `input`, `expected_output` (o `expected`, `output`) y,
 * si existe, `metadata` (objeto). Una línea que es un texto JSON ("¿...?") es un input sin esperado. Las líneas con JSON roto o sin input se saltan.
 */
export function itemsFromJsonl(text: string): { add: NewItem[]; skipped: number } {
  const add: NewItem[] = [];
  let skipped = 0;
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    if (typeof value === "string") {
      if (value.trim()) add.push({ input: value, expectedOutput: null, metadata: null });
      else skipped++;
      continue;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      skipped++;
      continue;
    }
    const record = value as Record<string, unknown>;
    const input = record.input;
    if (input == null || (typeof input === "string" && !input.trim())) {
      skipped++;
      continue;
    }
    const key = JSONL_EXPECTED_KEYS.find((k) => record[k] != null);
    const metadata = record.metadata && typeof record.metadata === "object" && !Array.isArray(record.metadata) ? (record.metadata as Record<string, unknown>) : null;
    add.push({ input, expectedOutput: key ? record[key] : null, metadata });
  }
  return { add, skipped };
}

/** Celda de Excel → texto (fechas en ISO, vacíos en blanco). */
export function xlsxCellText(cell: unknown): string {
  if (cell == null) return "";
  if (cell instanceof Date) return cell.toISOString();
  return typeof cell === "string" ? cell : String(cell);
}

// ---- duplicados ----

/** Mismo input tras pasar a minúsculas y colapsar espacios. Los valores no textuales se comparan como JSON. */
export function normalizeInput(value: unknown): string {
  return toCellText(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function bigrams(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) {
    const g = text.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Similitud de texto (Dice sobre pares de letras, 0 a 1). Sin IA: solo cuenta pares de letras comunes. */
export function textSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  return diceOf(bigrams(a), a.length - 1, bigrams(b), b.length - 1);
}

function diceOf(ga: Map<string, number>, na: number, gb: Map<string, number>, nb: number): number {
  let shared = 0;
  for (const [g, n] of ga) shared += Math.min(n, gb.get(g) ?? 0);
  return (2 * shared) / (na + nb);
}

/** Por encima de este valor dos inputs se consideran «casi iguales». */
export const NEAR_DUPLICATE_THRESHOLD = 0.9;

export interface DuplicateMatch {
  kind: "exact" | "near";
  /** 1 para exacto; la similitud para casi igual. */
  score: number;
  /** De dónde viene el parecido: un item del dataset o una fila anterior del mismo fichero. */
  source: "dataset" | "file";
  /** Posición (0 = primera) del item o de la fila con la que choca. */
  index: number;
}

/**
 * Para cada item nuevo, si repite (exacto) o se parece (casi igual) a un item ya guardado o a una fila anterior del mismo
 * fichero. `null` = es nuevo. Con muchos items solo se compara el parecido con los primeros `MAX_NEAR_CANDIDATES` guardados.
 */
const MAX_NEAR_CANDIDATES = 5000;
export function findDuplicates(incoming: unknown[], existing: unknown[]): (DuplicateMatch | null)[] {
  const pool: { text: string; grams: Map<string, number>; n: number; source: "dataset" | "file"; index: number }[] = [];
  const exact = new Map<string, { source: "dataset" | "file"; index: number }>();
  const add = (value: unknown, source: "dataset" | "file", index: number) => {
    const text = normalizeInput(value);
    if (!text) return;
    if (!exact.has(text)) exact.set(text, { source, index });
    if (pool.length < MAX_NEAR_CANDIDATES) pool.push({ text, grams: bigrams(text), n: Math.max(text.length - 1, 0), source, index });
  };
  existing.forEach((v, i) => add(v, "dataset", i));
  return incoming.map((value, i) => {
    const text = normalizeInput(value);
    let result: DuplicateMatch | null = null;
    if (text) {
      const hit = exact.get(text);
      if (hit) result = { kind: "exact", score: 1, ...hit };
      else if (text.length >= 2) {
        const grams = bigrams(text);
        const n = text.length - 1;
        let best: DuplicateMatch | null = null;
        for (const c of pool) {
          // con tamaños muy distintos el parecido no puede llegar al umbral: se salta sin comparar
          if (Math.min(n, c.n) / Math.max(n, c.n) < NEAR_DUPLICATE_THRESHOLD) continue;
          const score = diceOf(grams, n, c.grams, c.n);
          if (score >= NEAR_DUPLICATE_THRESHOLD && (!best || score > best.score)) best = { kind: "near", score, source: c.source, index: c.index };
        }
        result = best;
      }
    }
    add(value, "file", i);
    return result;
  });
}
