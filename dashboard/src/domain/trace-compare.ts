import type { SpanNodeDto } from "@contract";

/** Comparación de dos trazas (M2): qué pasos no tienen pareja, cuánto cambia cada cifra y cómo viaja en la URL. */

function flatten(roots: SpanNodeDto[]): SpanNodeDto[] {
  return roots.flatMap((node) => [node, ...flatten(node.children)]);
}

/** Dos pasos son pareja si tienen el mismo tipo y nombre, emparejados por orden de aparición. */
export function unmatchedSpans(a: SpanNodeDto[], b: SpanNodeDto[]): { onlyA: string[]; onlyB: string[] } {
  const key = (n: SpanNodeDto) => `${n.kind}\u0000${n.name}`;
  const pending = new Map<string, string[]>();
  for (const n of flatten(a)) pending.set(key(n), [...(pending.get(key(n)) ?? []), n.spanId]);
  const onlyB: string[] = [];
  for (const n of flatten(b)) if (!pending.get(key(n))?.shift()) onlyB.push(n.spanId);
  return { onlyA: [...pending.values()].flat(), onlyB };
}

/** Cambio de B respecto a A en tanto por uno; null si A es 0 (no hay porcentaje que dar). */
export function relativeChange(a: number, b: number): number | null {
  return a > 0 ? (b - a) / a : null;
}

export function formatChange(change: number): string {
  const pct = Math.round(change * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

/** `?compare=<a>,<b>`: exactamente dos ids distintos. */
export function parseCompare(raw: unknown): [string, string] | null {
  if (typeof raw !== "string") return null;
  const [a, b, ...rest] = raw.split(",");
  return a && b && a !== b && rest.length === 0 ? [a, b] : null;
}

/** A es la traza más antigua; una fila sin fecha conocida conserva su sitio. */
export function olderFirst(ids: [string, string], startTimeOf: (id: string) => string | undefined): [string, string] {
  const [a, b] = [startTimeOf(ids[0]), startTimeOf(ids[1])];
  return a && b && Date.parse(b) < Date.parse(a) ? [ids[1], ids[0]] : ids;
}
