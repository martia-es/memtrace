import type { Incident, IncidentChanges, IncidentEvent, NewIncident } from "@/domain/incident";

export interface PersonRef {
  userId: string;
  name: string;
}

/** Un incidente con plazo corriendo, para los avisos. */
export interface PendingIncident {
  incident: Incident;
  ownerEmail: string | null;
  recipients: string[];
  sent: string[];
}

export interface NewIncidentEvent {
  actor: string;
  kind: string;
  detail: string;
}

/** Incidentes graves, su historial y sus avisos en PostgreSQL (ADR-112). No hay borrado. */
export interface IncidentRepository {
  list(organizationId: string, experimentIds: string[]): Promise<Incident[]>;
  get(organizationId: string, incidentId: string): Promise<Incident | null>;
  listEvents(incidentId: string): Promise<IncidentEvent[]>;
  create(organizationId: string, userId: string, input: NewIncident & { alertName: string | null }, events: NewIncidentEvent[]): Promise<string>;
  /** Guarda los cambios, `notifiedAt` si viene y los eventos, en una sola transacción. */
  update(incidentId: string, changes: IncidentChanges & { notifiedAt?: string | null }, events: NewIncidentEvent[]): Promise<void>;
  /** Quién puede ser responsable: miembros del agente y de su organización. */
  listOwnerCandidates(experimentId: string): Promise<PersonRef[]>;
  getRecipients(organizationId: string): Promise<string[]>;
  setRecipients(organizationId: string, emails: string[]): Promise<void>;
  listPending(): Promise<PendingIncident[]>;
  markNotices(incidentId: string, kinds: string[]): Promise<void>;
}
