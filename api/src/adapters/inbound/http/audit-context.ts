import { requireUser } from "./auth-context";
import { getAudit, getIdentity } from "@/dependency-container";
import type { AuditAction } from "@/domain/audit";
import type { User } from "@/domain/identity";

/**
 * Deja constancia (ADR-084) de una acción de una persona sobre un experimento. `view`: apertura de contenido, que nunca rompe la
 * petición; las demás (`strict`) fallan si no se puede registrar. Solo guarda identificadores, nunca el contenido.
 */
export async function auditExperiment(
  user: Pick<User, "id" | "email">,
  experimentId: string,
  action: AuditAction,
  target: { type: string; id: string },
  mode: "view" | "strict" | "best-effort" = "best-effort",
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    const experiment = await getIdentity().identityRepository.getExperiment(experimentId);
    if (!experiment) return;
    const entry = {
      organizationId: experiment.organizationId,
      experimentId,
      actorUserId: user.id,
      actorLabel: user.email,
      action,
      targetType: target.type,
      targetId: target.id,
      metadata,
    };
    const audit = getAudit();
    if (mode === "view") await audit.recordView(entry);
    else if (mode === "strict") await audit.record(entry);
    else await audit.recordBestEffort(entry);
  } catch (error) {
    if (mode === "strict") throw error;
    console.error(`[audit] could not record ${action}:`, error);
  }
}

/** Igual que `auditExperiment`, para acciones que cuelgan de la organización (sin experimento). */
export async function auditOrganization(
  user: Pick<User, "id" | "email">,
  organizationId: string,
  action: AuditAction,
  target: { type: string; id: string },
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await getAudit().recordBestEffort({ organizationId, experimentId: null, actorUserId: user.id, actorLabel: user.email, action, targetType: target.type, targetId: target.id, metadata });
}

/** Contexto que los servicios de alertas reciben de la ruta: el experimento y su organización, ya comprobados al validar el permiso. */
export function auditContext(access: { organizationId: string }, experimentId: string): { experimentId: string; organizationId: string } {
  return { experimentId, organizationId: access.organizationId };
}

/** La persona de la sesión tal como la piden los servicios que auditan (`userId` + email). */
export function actorOf(user: Pick<User, "id" | "email">): { userId: string; email: string } {
  return { userId: user.id, email: user.email };
}

/** Acción sobre un prompt: es de la organización, no de un experimento. */
export async function auditPrompt(user: Pick<User, "id" | "email">, prompt: { id: string; organizationId: string }, action: AuditAction, metadata: Record<string, unknown> = {}): Promise<void> {
  await auditOrganization(user, prompt.organizationId, action, { type: "prompt", id: prompt.id }, metadata);
}

/** Un cambio que ordena el proveedor de identidad por SCIM: no hay persona detrás, el actor es «scim». */
export async function auditScim(organizationId: string, action: AuditAction, target: { type: string; id: string }, metadata: Record<string, unknown> = {}): Promise<void> {
  await getAudit().recordBestEffort({ organizationId, experimentId: null, actorUserId: null, actorLabel: "scim", action, targetType: target.type, targetId: target.id, metadata });
}

/**
 * Para rutas que aceptan sesión o API key de agente: con sesión, la persona; con API key, el actor es «api-key». Nunca rompe.
 */
export async function auditByRequest(bySession: boolean, experimentId: string, action: AuditAction, target: { type: string; id: string }): Promise<void> {
  const experiment = await getIdentity().identityRepository.getExperiment(experimentId);
  if (!experiment) return;
  const user = bySession ? await requireUser({ uncounted: true }) : null;
  const person = user && !(user instanceof Response) ? user : null;
  await getAudit().recordBestEffort({ organizationId: experiment.organizationId, experimentId, actorUserId: person?.id ?? null, actorLabel: person?.email ?? "api-key", action, targetType: target.type, targetId: target.id, metadata: {} });
}
