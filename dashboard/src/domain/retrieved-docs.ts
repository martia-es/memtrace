import type { SpanNodeDto } from "@contract";

export interface RetrievedDoc {
  rank: number;
  text: string;
  source: string | null;
  score: number | null;
  /** title or name from the metadata, else the source; null when the trace has neither */
  name: string | null;
  /** the rest of what is known about the document, as label and text */
  metadata: [string, string][];
}

const parse = (raw: string | undefined): unknown => {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
};

/** One document from a string or an object with text; null when the value is neither. */
function docOf(value: unknown, rank: number, needsText: boolean): RetrievedDoc | null {
  if (typeof value === "string") return { rank, text: value, source: null, score: null, name: null, metadata: [] };
  if (!value || typeof value !== "object") return null;
  const o = value as Record<string, unknown>;
  const text = o.text ?? o.content ?? o.page_content;
  if (needsText && typeof text !== "string") return null;
  const meta = (o.metadata && typeof o.metadata === "object" ? o.metadata : {}) as Record<string, unknown>;
  const source = [o.source, meta.source].find((v): v is string => typeof v === "string") ?? null;
  const score = [o.score, meta.score].find((v): v is number => typeof v === "number") ?? null;
  const titleKey = ["title", "name"].find((k) => typeof meta[k] === "string" && meta[k] !== "");
  const name = titleKey ? (meta[titleKey] as string) : source;
  const id = typeof o.id === "string" || typeof o.id === "number" ? o.id : null;
  const metadata: [string, string][] = Object.entries(meta)
    .filter(([k]) => k !== titleKey && k !== "source" && k !== "score" && !(k === "id" && id !== null))
    .map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]);
  if (titleKey && source) metadata.unshift(["source", source]);
  if (id !== null) metadata.push(["id", String(id)]);
  return { rank, text: typeof text === "string" ? text : "", source, score, name, metadata };
}

/**
 * The documents a retriever span returned: the chunks the SDK stored (ADR-044) or, without them, its output when it is a
 * list (or a `documents` list) of documents. Empty for any other span or shape, which keeps its usual view.
 */
export function retrievedDocs(node: SpanNodeDto): RetrievedDoc[] {
  if (node.kind !== "retriever") return [];
  const chunks = parse(node.attributes["memtrace.retriever.chunks"]);
  if (Array.isArray(chunks) && chunks.length > 0) return chunks.flatMap((c, i) => docOf(c, i + 1, false) ?? []);
  const raw: unknown = node.content?.output;
  const output = typeof raw === "string" ? parse(raw) : raw;
  const list = output && typeof output === "object" && "documents" in output ? (output as { documents: unknown }).documents : output;
  if (!Array.isArray(list)) return [];
  const docs = list.map((v, i) => docOf(v, i + 1, true));
  return docs.every((d): d is RetrievedDoc => d !== null) ? docs : [];
}
