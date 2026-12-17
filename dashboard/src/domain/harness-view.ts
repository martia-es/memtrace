import type { SpanNodeDto, TraceDetailResponse } from "@contract";

export interface HarnessFieldGroup {
  prefix: string;
  fields: { key: string; value: string }[];
}

export interface HarnessSummary {
  sandboxes: number;
  files: number;
  permissionsOk: number;
  permissionsDenied: number;
}

/** Atributos del núcleo: ya salen en el resto del inspector; el bloque del harness no los repite. */
const CORE_PREFIXES = ["gen_ai.", "memtrace.", "enduser."];

const a = (node: SpanNodeDto, key: string) => node.attributes[key] ?? "";

/** Los atributos de lista (`weldon.change.files`) llegan como texto JSON; si no lo es, se toma como un solo valor. */
function list(value: string): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* no era JSON */
  }
  return [value];
}

function flatten(roots: SpanNodeDto[], depth = 0): { node: SpanNodeDto; depth: number }[] {
  return roots.flatMap((node) => [{ node, depth }, ...flatten(node.children, depth + 1)]);
}

/** Lo que un span cuenta y no es del núcleo, agrupado por prefijo (`weldon.task`, `container`, `vcs.ref`...). Vacío si no hay nada. */
export function spanHarnessFields(node: SpanNodeDto): HarnessFieldGroup[] {
  const groups = new Map<string, HarnessFieldGroup>();
  for (const [key, value] of Object.entries(node.attributes).sort(([x], [y]) => x.localeCompare(y))) {
    if (!value || CORE_PREFIXES.some((p) => key.startsWith(p))) continue;
    const parts = key.split(".");
    const prefix = parts.length > 2 ? parts.slice(0, 2).join(".") : parts.length === 2 ? parts[0]! : "—";
    const field = parts.length > 2 ? parts.slice(2).join(".") : parts.length === 2 ? parts[1]! : key;
    if (!groups.has(prefix)) groups.set(prefix, { prefix, fields: [] });
    groups.get(prefix)!.fields.push({ key: field, value });
  }
  return [...groups.values()];
}

/** Si el valor es un objeto o una lista en JSON, lo devuelve ya parseado para pintarlo formateado; si no, `null`. */
export function harnessFieldJson(value: string): unknown {
  const v = value.trim();
  if (!v.startsWith("{") && !v.startsWith("[")) return null;
  try {
    return JSON.parse(v) as unknown;
  } catch {
    return null;
  }
}

export function harnessSummary(turns: TraceDetailResponse[]): HarnessSummary {
  const sandboxes = new Set<string>();
  let files = 0;
  let permissionsOk = 0;
  let permissionsDenied = 0;
  for (const turn of turns) {
    for (const { node } of flatten(turn.roots)) {
      const container = a(node, "container.name") || a(node, "container.id");
      if (container) sandboxes.add(container);
      files += list(a(node, "weldon.change.files")).length;
      const decision = a(node, "weldon.approval.decision");
      if (decision === "approved") permissionsOk++;
      else if (decision === "rejected" || a(node, "weldon.sandbox.denied") === "true") permissionsDenied++;
    }
  }
  return { sandboxes: sandboxes.size, files, permissionsOk, permissionsDenied };
}
