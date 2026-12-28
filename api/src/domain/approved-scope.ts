/**
 * Declarado contra desplegado (ADR-113): la ficha que gobierno firma para un agente y entorno, y su comparación con lo que
 * nombran los spans. Reglas puras. Lo que los spans no nombran es `not_observable`, nunca `match`.
 */
import { createHash } from "node:crypto";
import type { ConnectionKind } from "@/domain/assistant-registry";
import { ValidationError } from "@/domain/errors";

export interface ScopePrompt {
  name: string;
  version: number;
}

export interface ScopeConnection {
  kind: ConnectionKind;
  name: string;
  /** servidor MCP que expone la tool; null = función local o no se declara */
  via: string | null;
}

/** Evidencia de la evaluación con la que se aprobó: entra en el hash, no se compara con las trazas. */
export interface ScopeEvaluation {
  runId: string;
  name: string;
  datasetId: string;
  revision: string | null;
  itemCount: number;
  createdAt: string;
}

export interface ScopeContent {
  experimentId: string;
  environment: string;
  approvedBy: { id: string; email: string };
  approvedAt: string;
  prompts: Array<ScopePrompt & { promptId: string | null }>;
  models: string[];
  connections: ScopeConnection[];
  evaluation: ScopeEvaluation | null;
  note: string;
}

export interface ApprovedScope {
  id: string;
  experimentId: string;
  environment: string;
  content: ScopeContent;
  /** los bytes exactos que se firmaron */
  contentText: string;
  hash: string;
  createdAt: string;
  supersededAt: string | null;
  mutatedAt: string | null;
  mutationReason: string | null;
}

export interface ScopeInput {
  environment: string;
  prompts: ScopePrompt[];
  models: string[];
  connections: ScopeConnection[];
  evaluationRunId: string | null;
  note: string;
}

/** Cuándo y dónde se vio algo por primera vez en la ventana. */
export interface Sighting {
  traceId: string | null;
  firstSeenAt: string;
}

export interface Observation {
  from: string;
  to: string;
  /** llamadas al modelo de la ventana, y cuántas no nombran modelo o prompt */
  chatSpans: number;
  chatWithoutModel: number;
  chatWithoutPrompt: number;
  toolSpans: number;
  toolsWithoutName: number;
  prompts: Array<ScopePrompt & Sighting>;
  models: Array<{ name: string } & Sighting>;
  tools: Array<{ name: string; mcpServer: string | null } & Sighting>;
  agents: Array<{ name: string } & Sighting>;
}

export type CheckStatus = "match" | "differs" | "not_observable";
export type CheckKind = "prompt" | "model" | "connection";

export interface CheckItem {
  kind: CheckKind;
  /** nombre del prompt, del modelo o de la conexión (`tool:x`, `mcp_server:y`) */
  subject: string;
  approved: string | null;
  observed: string | null;
  status: CheckStatus;
  sighting: Sighting | null;
}

export interface ScopeCheck {
  status: CheckStatus;
  items: CheckItem[];
}

export const MAX_SCOPE_ENTRIES = 100;
export const MAX_SCOPE_NOTE = 1000;

export function validateScopeInput(input: ScopeInput): void {
  const fields: Record<string, string> = {};
  if (!input.environment.trim()) fields.environment = "Required";
  for (const key of ["prompts", "models", "connections"] as const) {
    if (input[key].length > MAX_SCOPE_ENTRIES) fields[key] = `At most ${MAX_SCOPE_ENTRIES}`;
  }
  if (input.note.length > MAX_SCOPE_NOTE) fields.note = `At most ${MAX_SCOPE_NOTE} characters`;
  if (new Set(input.prompts.map((p) => `${p.name} ${p.version}`)).size !== input.prompts.length) fields.prompts = "Repeated entry";
  if (input.prompts.length + input.models.length + input.connections.length === 0) fields.models = "Approve at least one prompt, model or connection";
  if (Object.keys(fields).length > 0) throw new ValidationError("Invalid approval", fields);
}

/** JSON con las claves ordenadas: el mismo contenido da siempre los mismos bytes. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return `{${entries.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function hashContent(contentText: string): string {
  return createHash("sha256").update(contentText, "utf8").digest("hex");
}

const connectionSubject = (kind: ConnectionKind, name: string) => `${kind}:${name}`;
const versions = (list: number[]) => [...new Set(list)].sort((a, b) => a - b).map((v) => `v${v}`).join(", ");

const worst = (statuses: CheckStatus[]): CheckStatus =>
  statuses.includes("differs") ? "differs" : statuses.includes("not_observable") || statuses.length === 0 ? "not_observable" : "match";

function checkPrompts(scope: ScopeContent, seen: Observation, earlier: ScopeContent[]): CheckItem[] {
  const items: CheckItem[] = [];
  // volver a una versión que ya se aprobó en este entorno no es una diferencia
  const names = new Set([...scope.prompts.map((p) => p.name), ...seen.prompts.map((p) => p.name)]);
  for (const name of names) {
    const current = scope.prompts.filter((p) => p.name === name).map((p) => p.version);
    const allowed = new Set([...current, ...earlier.flatMap((s) => s.prompts.filter((p) => p.name === name).map((p) => p.version))]);
    const approved = current.length ? versions(current) : null;
    const observed = seen.prompts.filter((p) => p.name === name);
    const wrong = observed.filter((p) => !allowed.has(p.version));
    for (const p of wrong) items.push({ kind: "prompt", subject: name, approved, observed: `v${p.version}`, status: "differs", sighting: { traceId: p.traceId, firstSeenAt: p.firstSeenAt } });
    if (wrong.length > 0) continue;
    const complete = observed.length > 0 && seen.chatWithoutPrompt === 0;
    items.push({ kind: "prompt", subject: name, approved, observed: observed.length ? versions(observed.map((p) => p.version)) : null, status: complete ? "match" : "not_observable", sighting: null });
  }
  return items;
}

function checkModels(scope: ScopeContent, seen: Observation, earlier: ScopeContent[]): CheckItem[] {
  const allowed = new Set([...scope.models, ...earlier.flatMap((s) => s.models)]);
  const approved = scope.models.length ? scope.models.join(", ") : null;
  const items: CheckItem[] = seen.models
    .filter((m) => !allowed.has(m.name))
    .map((m) => ({ kind: "model", subject: m.name, approved, observed: m.name, status: "differs", sighting: { traceId: m.traceId, firstSeenAt: m.firstSeenAt } }));
  for (const name of scope.models) {
    const found = seen.models.some((m) => m.name === name);
    items.push({ kind: "model", subject: name, approved: name, observed: found ? name : null, status: found && seen.chatWithoutModel === 0 ? "match" : "not_observable", sighting: null });
  }
  if (items.length === 0) items.push({ kind: "model", subject: "model", approved, observed: null, status: "not_observable", sighting: null });
  return items;
}

/** Tools y conexiones: solo contra la ficha vigente, lo que se retiró deja de estar permitido. */
function checkConnections(scope: ScopeContent, seen: Observation): CheckItem[] {
  const items: CheckItem[] = [];
  const of = (kind: ConnectionKind) => scope.connections.filter((c) => c.kind === kind);
  const differs = (subject: string, approved: string | null, observed: string, s: Sighting) =>
    items.push({ kind: "connection", subject, approved, observed, status: "differs", sighting: { traceId: s.traceId, firstSeenAt: s.firstSeenAt } });
  const seenItem = (subject: string, approved: string, found: boolean, complete: boolean) =>
    items.push({ kind: "connection", subject, approved, observed: found ? approved : null, status: found && complete ? "match" : "not_observable", sighting: null });

  const namedTools = seen.toolsWithoutName === 0;
  for (const t of seen.tools) {
    const allowed = of("tool").filter((c) => c.name === t.name);
    const subject = connectionSubject("tool", t.name);
    if (allowed.length === 0) differs(subject, null, t.name, t);
    else if (t.mcpServer && !allowed.some((c) => c.via === null || c.via === t.mcpServer)) differs(subject, `${t.name} (${allowed.map((c) => c.via).join(", ")})`, `${t.name} (${t.mcpServer})`, t);
  }
  for (const c of of("tool")) {
    const subject = connectionSubject("tool", c.name);
    if (items.some((i) => i.subject === subject)) continue;
    const spans = seen.tools.filter((t) => t.name === c.name);
    // si la ficha dice qué servidor la expone y el span no lo nombra, no se puede comprobar
    seenItem(subject, c.name, spans.length > 0, namedTools && (c.via === null || spans.every((t) => t.mcpServer === c.via)));
  }

  const servers = new Set([...of("mcp_server").map((c) => c.name), ...of("tool").flatMap((c) => (c.via ? [c.via] : []))]);
  const reported = new Set<string>();
  for (const t of seen.tools) {
    if (!t.mcpServer || servers.has(t.mcpServer) || reported.has(t.mcpServer)) continue;
    reported.add(t.mcpServer);
    differs(connectionSubject("mcp_server", t.mcpServer), null, t.mcpServer, t);
  }
  for (const c of of("mcp_server")) {
    const found = seen.tools.some((t) => t.mcpServer === c.name);
    seenItem(connectionSubject("mcp_server", c.name), c.name, found, seen.tools.every((t) => t.mcpServer !== null));
  }

  for (const a of seen.agents) if (!of("agent").some((c) => c.name === a.name)) differs(connectionSubject("agent", a.name), null, a.name, a);
  for (const c of of("agent")) seenItem(connectionSubject("agent", c.name), c.name, seen.agents.some((a) => a.name === c.name), true);

  // sin un solo span de tool no se puede afirmar que no se llamó a nada fuera de la ficha
  if (seen.toolSpans === 0) items.push({ kind: "connection", subject: "tools", approved: null, observed: null, status: "not_observable", sighting: null });
  else if (!namedTools) items.push({ kind: "connection", subject: "unnamed tools", approved: null, observed: null, status: "not_observable", sighting: null });
  return items;
}

/** `earlier`: fichas anteriores del mismo entorno que siguen íntegras (para el rollback de prompt y modelo). */
export function compareScope(scope: ScopeContent, seen: Observation, earlier: ScopeContent[] = []): ScopeCheck {
  const items = [...checkPrompts(scope, seen, earlier), ...checkModels(scope, seen, earlier), ...checkConnections(scope, seen)];
  return { status: worst(items.map((i) => i.status)), items };
}

export type FindingKind = CheckKind | "mutation";

export interface NewFinding {
  scopeId: string;
  experimentId: string;
  environment: string;
  kind: FindingKind;
  subject: string;
  approved: string | null;
  observed: string;
  traceId: string | null;
  firstSeenAt: string;
}

export interface ScopeFinding extends NewFinding {
  id: string;
  createdAt: string;
  /** quién firmó la ficha, cuándo y con qué hash: lo que un auditor pregunta */
  approvedBy: { id: string; email: string };
  approvedAt: string;
  scopeHash: string;
  evaluation: ScopeEvaluation | null;
}

export function findingsOf(scope: ApprovedScope, check: ScopeCheck): NewFinding[] {
  return check.items
    .filter((i) => i.status === "differs")
    .map((i) => ({
      scopeId: scope.id,
      experimentId: scope.experimentId,
      environment: scope.environment,
      kind: i.kind,
      subject: i.subject,
      approved: i.approved,
      observed: i.observed!,
      traceId: i.sighting?.traceId ?? null,
      firstSeenAt: i.sighting!.firstSeenAt,
    }));
}

/** ¿Siguen siendo los bytes que se firmaron, y la fila describe lo mismo? Devuelve el motivo o null. */
export function integrityProblem(scope: Pick<ApprovedScope, "contentText" | "hash" | "experimentId" | "environment">): string | null {
  if (hashContent(scope.contentText) !== scope.hash) return "The content no longer matches its hash";
  try {
    const content = JSON.parse(scope.contentText) as ScopeContent;
    if (content.experimentId !== scope.experimentId || content.environment !== scope.environment) return "The record points to another agent or environment";
  } catch {
    return "The content can no longer be read";
  }
  return null;
}
