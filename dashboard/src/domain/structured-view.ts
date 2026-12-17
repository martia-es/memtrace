/**
 * A JSON object read as rows instead of braces: scalars as `key | value`, nested objects flattened one level with
 * dotted keys (`current.temperature_c`) and lists of objects as a small table. The raw JSON stays one click away.
 */
export type StructuredRow =
  | { kind: "field"; key: string; value: string }
  | { kind: "table"; key: string; columns: string[]; rows: string[][]; total: number };

const MAX_VALUE = 200;
const MAX_COLUMNS = 6;
const MAX_TABLE_ROWS = 50;

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const compact = (v: unknown): string => {
  const text = v === null || v === undefined ? "–" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE - 1)}…` : text;
};

function collect(value: Record<string, unknown>, prefix: string, depth: number, out: StructuredRow[]): void {
  for (const [k, v] of Object.entries(value)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isObject(v) && depth < 1 && Object.keys(v).length > 0) {
      collect(v, key, depth + 1, out);
    } else if (Array.isArray(v) && v.length > 0 && v.every(isObject)) {
      const objects = v as Record<string, unknown>[];
      const columns = Object.keys(objects[0]!).slice(0, MAX_COLUMNS);
      out.push({ kind: "table", key, columns, rows: objects.slice(0, MAX_TABLE_ROWS).map((o) => columns.map((c) => compact(o[c]))), total: objects.length });
    } else if (Array.isArray(v) && v.every((x) => x === null || typeof x !== "object")) {
      out.push({ kind: "field", key, value: v.map(compact).join(", ") || "–" });
    } else {
      out.push({ kind: "field", key, value: compact(v) });
    }
  }
}

const PY_WORDS: Record<string, string> = { None: "null", True: "true", False: "false" };

/** A Python `repr` of a dict (single quotes, None/True/False) rewritten as JSON; null when it does not read as one. */
function pythonToJson(text: string): string | null {
  let out = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (c === "'" || c === '"') {
      let str = "";
      i++;
      while (i < text.length && text[i] !== c) {
        if (text[i] === "\\" && i + 1 < text.length) {
          const next = text[i + 1]!;
          str += next === "'" ? "'" : `\\${next}`;
          i += 2;
        } else {
          str += text[i] === '"' ? '\\"' : text[i]!;
          i++;
        }
      }
      if (i >= text.length) return null;
      i++;
      out += `"${str}"`;
    } else if (/[A-Za-z_]/.test(c)) {
      const word = /^[A-Za-z_]\w*/.exec(text.slice(i))![0];
      out += PY_WORDS[word] ?? word;
      i += word.length;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function parseObject(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const json = pythonToJson(text);
    return json === null ? undefined : JSON.parse(json);
  }
}

/** The rows for a JSON (or Python dict) text, or null when it is not an object (plain text, a list, a number…). */
export function structuredRows(json: string): StructuredRow[] | null {
  const text = json.trim();
  if (!text.startsWith("{")) return null;
  try {
    const parsed: unknown = parseObject(text);
    if (!isObject(parsed) || Object.keys(parsed).length === 0) return null;
    const rows: StructuredRow[] = [];
    collect(parsed, "", 0, rows);
    return rows;
  } catch {
    return null;
  }
}
