import type { ApprovedScope, NewFinding, Observation, ScopeFinding } from "@/domain/approved-scope";
import type { TenantScope } from "@/domain/tenant";

export interface NewScope {
  experimentId: string;
  environment: string;
  contentText: string;
  hash: string;
  approvedBy: string;
}

export interface FindingsToEmail {
  experimentId: string;
  experimentName: string;
  organizationId: string;
  recipients: string[];
  findings: ScopeFinding[];
}

/** Fichas firmadas y hallazgos (ADR-113). Las fichas no se editan ni los hallazgos se borran. */
export interface ApprovedScopeRepository {
  /** Firma una ficha y marca como sustituida la vigente del mismo agente y entorno. */
  create(scope: NewScope): Promise<ApprovedScope>;
  /** Las más nuevas primero. */
  list(experimentId: string): Promise<ApprovedScope[]>;
  /** Las vigentes (sin sustituir) de agentes no retirados. */
  listCurrent(): Promise<Array<ApprovedScope & { serviceName: string }>>;
  listAll(): Promise<ApprovedScope[]>;
  markMutated(scopeId: string, reason: string, at: Date): Promise<void>;
  /** Uno por ficha, tipo, asunto y valor visto: repetirlo no crea otro y conserva la primera vez. Devuelve los nuevos. */
  recordFindings(findings: NewFinding[]): Promise<number>;
  listFindings(experimentIds: string[], limit: number): Promise<ScopeFinding[]>;
  /** sin enviar, de agentes con destinatarios */
  listFindingsToEmail(): Promise<FindingsToEmail[]>;
  markEmailed(experimentId: string, findingIds: string[], emailed: number, at: Date): Promise<void>;
}

export interface ScopeObservationSource {
  /** Lo que nombran los spans de ese agente y entorno en `[from, to)`. */
  observe(scope: TenantScope, environment: string, from: Date, to: Date): Promise<Observation>;
}
