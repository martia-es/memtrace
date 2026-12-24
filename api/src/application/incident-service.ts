import type { AuditService } from "@/application/audit-service";
import type { IncidentRepository, NewIncidentEvent, PersonRef } from "@/application/ports/incident-repository";
import { IncidentForbiddenError, IncidentNotFoundError, ValidationError } from "@/domain/errors";
import { dueAt, isPending, validateIncidentChanges, validateNewIncident, validateRecipients, type Incident, type IncidentChanges, type IncidentEvent } from "@/domain/incident";
import type { ExperimentSummary } from "@/domain/identity";

export interface IncidentActor {
  userId: string;
  email: string;
}

export interface IncidentView extends Incident {
  dueAt: string;
  /** true si la persona puede editarlo */
  canManage: boolean;
}

export interface IncidentList {
  items: IncidentView[];
  /** agentes sobre los que puede abrir un incidente, con quién puede ser responsable */
  agents: Array<{ experimentId: string; name: string; people: PersonRef[] }>;
}

interface Dependencies {
  repo: IncidentRepository;
  audit: AuditService;
  experimentsFor(userId: string): Promise<ExperimentSummary[]>;
  alertName(experimentId: string, ruleId: string): Promise<string | null>;
  now?: () => Date;
}

/**
 * Incidentes graves (ADR-112). Los ve quien puede leer el agente (`experiment:read` o `incident:manage`) y los cambia quien
 * tiene `incident:manage` sobre él. Un agente que no se puede ver responde 404, no 403. Cada cambio queda en el historial del
 * incidente y en la auditoría.
 */
export class IncidentService {
  private readonly now: () => Date;

  constructor(private readonly deps: Dependencies) {
    this.now = deps.now ?? (() => new Date());
  }

  async list(userId: string, organizationId: string): Promise<IncidentList> {
    const { readable, manageable } = await this.access(userId, organizationId);
    const items = await this.deps.repo.list(organizationId, [...readable.keys()]);
    const agents = await Promise.all(
      [...manageable].map(async (experimentId) => ({ experimentId, name: readable.get(experimentId)!, people: await this.deps.repo.listOwnerCandidates(experimentId) })),
    );
    return { items: items.map((i) => this.view(i, manageable)), agents };
  }

  async get(userId: string, organizationId: string, incidentId: string): Promise<{ incident: IncidentView; events: IncidentEvent[] }> {
    const { readable, manageable } = await this.access(userId, organizationId);
    const incident = await this.deps.repo.get(organizationId, incidentId);
    if (!incident || !readable.has(incident.experimentId)) throw new IncidentNotFoundError();
    return { incident: this.view(incident, manageable), events: await this.deps.repo.listEvents(incident.id) };
  }

  async create(actor: IncidentActor, organizationId: string, body: Record<string, unknown>): Promise<IncidentView> {
    const input = validateNewIncident(body, this.now());
    const { manageable } = await this.requireManage(actor.userId, organizationId, input.experimentId);
    await this.checkOwner(input.experimentId, input.ownerUserId);
    let alertName: string | null = null;
    if (input.alertRuleId) {
      alertName = await this.deps.alertName(input.experimentId, input.alertRuleId);
      if (alertName === null) throw new ValidationError("Invalid incident", { alertRuleId: "That alert does not belong to this agent" });
    }
    const events: NewIncidentEvent[] = [{ actor: actor.email, kind: "opened", detail: alertName ?? "" }];
    const id = await this.deps.repo.create(organizationId, actor.userId, { ...input, alertName }, events);
    await this.record(actor, organizationId, input.experimentId, "incident.create", id, { severity: input.severity });
    return this.view((await this.deps.repo.get(organizationId, id))!, manageable);
  }

  async update(actor: IncidentActor, organizationId: string, incidentId: string, body: Record<string, unknown>): Promise<IncidentView> {
    const current = await this.deps.repo.get(organizationId, incidentId);
    if (!current) throw new IncidentNotFoundError();
    const { manageable } = await this.requireManage(actor.userId, organizationId, current.experimentId);
    const requested = validateIncidentChanges(body, this.now());
    const changes: IncidentChanges & { notifiedAt?: string | null } = {};
    const events: NewIncidentEvent[] = [];
    for (const [key, value] of Object.entries(requested) as Array<[keyof IncidentChanges, unknown]>) {
      if (JSON.stringify(current[key]) === JSON.stringify(value)) continue;
      Object.assign(changes, { [key]: value });
      // la descripción no se copia al historial: puede ser larga y lo que importa es que cambió
      events.push({ actor: actor.email, kind: key, detail: key === "description" || key === "ownerUserId" ? "" : String(value) });
    }
    if (events.length === 0) return this.view(current, manageable);
    if (changes.ownerUserId) {
      await this.checkOwner(current.experimentId, changes.ownerUserId);
      const owner = (await this.deps.repo.listOwnerCandidates(current.experimentId)).find((p) => p.userId === changes.ownerUserId);
      events.find((e) => e.kind === "ownerUserId")!.detail = owner?.name ?? "";
    }
    if (changes.status === "notified") changes.notifiedAt = this.now().toISOString();
    else if (changes.status && isPending(changes.status)) changes.notifiedAt = null;
    await this.deps.repo.update(incidentId, changes, events);
    await this.record(actor, organizationId, current.experimentId, "incident.update", incidentId, { changed: events.map((e) => e.kind).join(",") });
    return this.view((await this.deps.repo.get(organizationId, incidentId))!, manageable);
  }

  getRecipients(organizationId: string): Promise<string[]> {
    return this.deps.repo.getRecipients(organizationId);
  }

  /** La autorización (gobierno de la organización) la decide la ruta. */
  async setRecipients(actor: IncidentActor, organizationId: string, value: unknown): Promise<string[]> {
    const emails = validateRecipients(value);
    await this.deps.repo.setRecipients(organizationId, emails);
    await this.deps.audit.record({ organizationId, experimentId: null, actorUserId: actor.userId, actorLabel: actor.email, action: "incident_recipients.update", targetType: "organization", targetId: organizationId, metadata: { recipients: emails.length } });
    return emails;
  }

  // ------------------------------------------------------------ internos

  private async access(userId: string, organizationId: string) {
    const experiments = (await this.deps.experimentsFor(userId)).filter((e) => e.organizationId === organizationId);
    const manageable = new Set(experiments.filter((e) => e.permissions.includes("incident:manage")).map((e) => e.id));
    const readable = new Map(experiments.filter((e) => manageable.has(e.id) || e.permissions.includes("experiment:read")).map((e) => [e.id, e.name]));
    return { readable, manageable };
  }

  private async requireManage(userId: string, organizationId: string, experimentId: string) {
    const access = await this.access(userId, organizationId);
    if (!access.readable.has(experimentId)) throw new IncidentNotFoundError();
    if (!access.manageable.has(experimentId)) throw new IncidentForbiddenError("incident:manage");
    return access;
  }

  private async checkOwner(experimentId: string, ownerUserId: string | null): Promise<void> {
    if (ownerUserId === null) return;
    if (!(await this.deps.repo.listOwnerCandidates(experimentId)).some((p) => p.userId === ownerUserId)) {
      throw new ValidationError("Invalid incident", { ownerUserId: "That person has no access to this agent" });
    }
  }

  private view(incident: Incident, manageable: Set<string>): IncidentView {
    return { ...incident, dueAt: dueAt(incident).toISOString(), canManage: manageable.has(incident.experimentId) };
  }

  private record(actor: IncidentActor, organizationId: string, experimentId: string, action: "incident.create" | "incident.update", targetId: string, metadata: Record<string, unknown>) {
    return this.deps.audit.record({ organizationId, experimentId, actorUserId: actor.userId, actorLabel: actor.email, action, targetType: "incident", targetId, metadata });
  }
}
