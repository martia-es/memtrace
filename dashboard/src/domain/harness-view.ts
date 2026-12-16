import type { SpanNodeDto, TraceDetailResponse } from "@contract";

/** Qué clase de cosa hizo el harness. Núcleo común: se calcula de GenAI y del vocabulario compartido, no de un harness concreto. */
export type HarnessEventKind = "turn" | "model" | "tool" | "permission" | "denied" | "change" | "check" | "transition" | "delivery";

export interface HarnessEvent {
  key: string;
  kind: HarnessEventKind;
  title: string;
  detail: string;
  startTime: string;
  /** nivel de anidación dentro del turno (0 = el turno) */
  depth: number;
  failed: boolean;
  /** archivos tocados fuera del alcance de la tarea (solo en los cambios) */
  outside: string[];
  traceId: string;
  spanId: string;
}

export interface HarnessFieldGroup {
  prefix: string;
  fields: { key: string; values: string[] }[];
}

export interface HarnessSummary {
  sandboxes: number;
  files: number;
  permissionsOk: number;
  permissionsDenied: number;
}

/** Atributos del núcleo: ya salen en la línea de tiempo o en el resto de la página; el panel dinámico no los repite. */
const CORE_PREFIXES = ["gen_ai.", "memtrace.", "enduser."];
const MAX_VALUES = 5;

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

function classify(node: SpanNodeDto): { kind: HarnessEventKind; title: string; detail: string; outside?: string[] } | null {
  const decision = a(node, "weldon.approval.decision");
  if (decision === "rejected" || a(node, "weldon.sandbox.denied") === "true") {
    const reason = a(node, "weldon.approval.reason");
    return { kind: "denied", title: node.name, detail: reason || a(node, "weldon.approval.kind") || "" };
  }
  if (decision === "approved") return { kind: "permission", title: node.name, detail: [a(node, "weldon.approval.kind"), a(node, "weldon.approval.by")].filter(Boolean).join(" · ") };
  if (a(node, "weldon.change.files")) {
    const files = list(a(node, "weldon.change.files"));
    const outside = list(a(node, "weldon.change.outside"));
    const shown = files.slice(0, 3).join(", ") + (files.length > 3 ? ` +${files.length - 3}` : "");
    return { kind: "change", title: node.name, detail: shown, outside };
  }
  if (a(node, "weldon.check.name")) return { kind: "check", title: a(node, "weldon.check.name"), detail: a(node, "weldon.check.command") };
  if (a(node, "weldon.transition.from")) return { kind: "transition", title: `${a(node, "weldon.transition.from")} → ${a(node, "weldon.transition.to")}`, detail: a(node, "weldon.transition.unmet") };
  if (a(node, "weldon.delivery.mode")) return { kind: "delivery", title: node.name, detail: a(node, "weldon.delivery.mode") };
  const operation = node.genAi?.operation ?? a(node, "gen_ai.operation.name");
  if (operation === "invoke_agent") return { kind: "turn", title: node.name, detail: "" };
  if (operation === "chat") {
    const tokens = (node.genAi?.inputTokens ?? 0) + (node.genAi?.outputTokens ?? 0);
    return { kind: "model", title: node.genAi?.requestModel ?? node.name, detail: tokens ? `${tokens} tokens` : "" };
  }
  if (operation === "execute_tool") return { kind: "tool", title: node.genAi?.toolName ?? node.name, detail: a(node, "weldon.sandbox.kind") };
  return null;
}

/** Línea de tiempo de la conversación: un evento por span que el harness reporta como suyo, en orden cronológico. */
export function harnessEvents(turns: TraceDetailResponse[]): HarnessEvent[] {
  const events: HarnessEvent[] = [];
  for (const turn of turns) {
    for (const { node, depth } of flatten(turn.roots)) {
      const found = classify(node);
      if (!found) continue;
      events.push({ key: `${turn.traceId}:${node.spanId}`, ...found, startTime: node.startTime, depth: Math.min(depth, 3), failed: found.kind === "denied" || node.status.code === "error", outside: found.outside ?? [], traceId: turn.traceId, spanId: node.spanId });
    }
  }
  return events.sort((x, y) => Date.parse(x.startTime) - Date.parse(y.startTime));
}

/** Lo que el harness cuenta y no es del núcleo, agrupado por prefijo (`weldon.task`, `vcs.ref.head`...), con los valores vistos. */
export function harnessFields(turns: TraceDetailResponse[]): HarnessFieldGroup[] {
  const seen = new Map<string, Set<string>>();
  for (const turn of turns) {
    for (const { node } of flatten(turn.roots)) {
      for (const [key, value] of Object.entries(node.attributes)) {
        if (!value || CORE_PREFIXES.some((p) => key.startsWith(p))) continue;
        if (!seen.has(key)) seen.set(key, new Set());
        const values = seen.get(key)!;
        if (values.size < MAX_VALUES) values.add(value);
      }
    }
  }
  const groups = new Map<string, HarnessFieldGroup>();
  for (const [key, values] of [...seen].sort(([x], [y]) => x.localeCompare(y))) {
    const parts = key.split(".");
    const prefix = parts.length > 2 ? parts.slice(0, 2).join(".") : parts.length === 2 ? parts[0]! : "—";
    const field = parts.length > 2 ? parts.slice(2).join(".") : parts.length === 2 ? parts[1]! : key;
    if (!groups.has(prefix)) groups.set(prefix, { prefix, fields: [] });
    groups.get(prefix)!.fields.push({ key: field, values: [...values] });
  }
  return [...groups.values()];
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
