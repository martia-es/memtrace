import { ValidationError } from "./errors";

/** Incidentes graves (AI Act, arts. 72-73). Lógica pura: ni bases de datos ni reloj propio. */

export const INCIDENT_SEVERITIES = ["unassessed", "serious", "death", "widespread"] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];
export const INCIDENT_STATUSES = ["open", "investigating", "notified", "closed", "dismissed"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** Días para notificar desde que se tiene conocimiento (art. 73). Sin valorar cuenta como el plazo general. */
export const DEADLINE_DAYS: Record<IncidentSeverity, number> = { unassessed: 15, serious: 15, death: 10, widespread: 2 };

export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 4000;
export const MAX_INCIDENT_TRACES = 20;
export const MAX_INCIDENT_RECIPIENTS = 10;

const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

export interface Incident {
  id: string;
  organizationId: string;
  experimentId: string;
  experimentName: string;
  /** null = sin clasificar */
  riskLevel: string | null;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  ownerUserId: string | null;
  ownerName: string | null;
  awareAt: string;
  notifiedAt: string | null;
  alertRuleId: string | null;
  alertName: string | null;
  traceIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface IncidentEvent {
  at: string;
  actor: string;
  kind: string;
  detail: string;
}

/** El plazo solo corre mientras no se ha notificado, cerrado ni descartado. */
export const isPending = (status: IncidentStatus): boolean => status === "open" || status === "investigating";

export function dueAt(incident: { awareAt: string | Date; severity: IncidentSeverity }): Date {
  return new Date(new Date(incident.awareAt).getTime() + DEADLINE_DAYS[incident.severity] * DAY_MS);
}

/** Días que quedan, redondeando hacia arriba; 0 o negativo = vencido. */
export function daysLeft(due: Date, now: Date): number {
  return Math.ceil((due.getTime() - now.getTime()) / DAY_MS);
}

export interface Notice {
  /** `assigned:<userId>`, `halfway` o `day_before` */
  kind: string;
  /** las marcas que quedan hechas al enviar este aviso */
  marks: string[];
}

/** Qué avisos tocan ahora. Si ya es la víspera, el de mitad de plazo se da por hecho: no se mandan los dos a la vez. */
export function noticesDue(incident: { awareAt: string; severity: IncidentSeverity; status: IncidentStatus; ownerUserId: string | null }, sent: ReadonlySet<string>, now: Date): Notice[] {
  if (!isPending(incident.status)) return [];
  const notices: Notice[] = [];
  const assigned = incident.ownerUserId ? `assigned:${incident.ownerUserId}` : null;
  if (assigned && !sent.has(assigned)) notices.push({ kind: assigned, marks: [assigned] });
  const due = dueAt(incident).getTime();
  const halfway = new Date(incident.awareAt).getTime() + (DEADLINE_DAYS[incident.severity] * DAY_MS) / 2;
  if (now.getTime() >= due - DAY_MS) {
    if (!sent.has("day_before")) notices.push({ kind: "day_before", marks: ["day_before", "halfway"] });
  } else if (now.getTime() >= halfway && !sent.has("halfway")) {
    notices.push({ kind: "halfway", marks: ["halfway"] });
  }
  return notices;
}

export interface IncidentChanges {
  title?: string;
  description?: string;
  severity?: IncidentSeverity;
  status?: IncidentStatus;
  ownerUserId?: string | null;
  awareAt?: string;
  traceIds?: string[];
}

export interface NewIncident {
  experimentId: string;
  title: string;
  description: string;
  severity: IncidentSeverity;
  ownerUserId: string | null;
  awareAt: string;
  alertRuleId: string | null;
  traceIds: string[];
}

/** Valida los campos presentes en `body`; los ausentes no se tocan. */
export function validateIncidentChanges(body: Record<string, unknown>, now: Date): IncidentChanges {
  const errors: Record<string, string> = {};
  const changes: IncidentChanges = {};
  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title.length < 1 || title.length > MAX_TITLE_LENGTH) errors.title = `Between 1 and ${MAX_TITLE_LENGTH} characters`;
    else changes.title = title;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string" || body.description.length > MAX_DESCRIPTION_LENGTH) errors.description = `At most ${MAX_DESCRIPTION_LENGTH} characters`;
    else changes.description = body.description.trim();
  }
  if (body.severity !== undefined) {
    if (!(INCIDENT_SEVERITIES as readonly unknown[]).includes(body.severity)) errors.severity = `One of ${INCIDENT_SEVERITIES.join(", ")}`;
    else changes.severity = body.severity as IncidentSeverity;
  }
  if (body.status !== undefined) {
    if (!(INCIDENT_STATUSES as readonly unknown[]).includes(body.status)) errors.status = `One of ${INCIDENT_STATUSES.join(", ")}`;
    else changes.status = body.status as IncidentStatus;
  }
  if (body.ownerUserId !== undefined) {
    if (body.ownerUserId !== null && !(typeof body.ownerUserId === "string" && UUID.test(body.ownerUserId))) errors.ownerUserId = "Not a user";
    else changes.ownerUserId = body.ownerUserId as string | null;
  }
  if (body.awareAt !== undefined) {
    const time = typeof body.awareAt === "string" ? Date.parse(body.awareAt) : Number.NaN;
    if (!Number.isFinite(time) || time > now.getTime() + 60_000) errors.awareAt = "A date that is not in the future";
    else changes.awareAt = new Date(time).toISOString();
  }
  if (body.traceIds !== undefined) {
    const ids = body.traceIds;
    if (!Array.isArray(ids) || ids.length > MAX_INCIDENT_TRACES || ids.some((id) => typeof id !== "string" || !/^[\w-]{1,64}$/.test(id))) errors.traceIds = `At most ${MAX_INCIDENT_TRACES} trace ids`;
    else changes.traceIds = [...new Set(ids as string[])];
  }
  if (Object.keys(errors).length > 0) throw new ValidationError("Invalid incident", errors);
  return changes;
}

export function validateNewIncident(body: Record<string, unknown>, now: Date): NewIncident {
  const changes = validateIncidentChanges({ ...body, status: undefined, title: body.title ?? "" }, now);
  const errors: Record<string, string> = {};
  if (typeof body.experimentId !== "string" || !UUID.test(body.experimentId)) errors.experimentId = "Choose an agent";
  const alertRuleId = body.alertRuleId ?? null;
  if (alertRuleId !== null && !(typeof alertRuleId === "string" && UUID.test(alertRuleId))) errors.alertRuleId = "Not an alert";
  if (Object.keys(errors).length > 0) throw new ValidationError("Invalid incident", errors);
  return {
    experimentId: body.experimentId as string,
    title: changes.title!,
    description: changes.description ?? "",
    severity: changes.severity ?? "unassessed",
    ownerUserId: changes.ownerUserId ?? null,
    awareAt: changes.awareAt ?? now.toISOString(),
    alertRuleId: alertRuleId as string | null,
    traceIds: changes.traceIds ?? [],
  };
}

export function validateRecipients(value: unknown): string[] {
  const list = Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v.trim().toLowerCase() : "")) : null;
  if (!list || list.length > MAX_INCIDENT_RECIPIENTS || list.some((e) => e.length > 254 || !EMAIL.test(e))) {
    throw new ValidationError("Invalid recipients", { emails: `At most ${MAX_INCIDENT_RECIPIENTS} email addresses` });
  }
  return [...new Set(list)];
}
