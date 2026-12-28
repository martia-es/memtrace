import type { ApprovedScopeRepository, ScopeObservationSource } from "@/application/ports/approved-scope-repository";
import type { AssistantRegistryRepository } from "@/application/ports/assistant-registry-repository";
import type { IdentityRepository } from "@/application/ports/identity-repository";
import type { PromptRepository } from "@/application/ports/prompt-repository";
import {
  canonicalJson,
  compareScope,
  findingsOf,
  hashContent,
  integrityProblem,
  validateScopeInput,
  type ApprovedScope,
  type Observation,
  type ScopeCheck,
  type ScopeContent,
  type ScopeFinding,
  type ScopeInput,
} from "@/domain/approved-scope";
import { AssistantNotFoundError, ValidationError } from "@/domain/errors";

/** Cuánto hacia atrás se mira en cada comprobación; nunca antes de la firma. */
export const CHECK_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Ventana con la que se prerrellena una ficha nueva. */
const DRAFT_WINDOW_MS = 7 * CHECK_WINDOW_MS;

export interface EnvironmentCheck extends ScopeCheck {
  scope: ApprovedScope;
  from: string;
  to: string;
}

export class ApprovedScopeService {
  constructor(
    private readonly scopes: ApprovedScopeRepository,
    private readonly observations: ScopeObservationSource,
    private readonly identity: Pick<IdentityRepository, "getExperiment" | "listRunsForExperiment">,
    private readonly registry: Pick<AssistantRegistryRepository, "listEnvironments" | "listConnections">,
    private readonly prompts: Pick<PromptRepository, "findByName" | "getVersion">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async experiment(experimentId: string) {
    const experiment = await this.identity.getExperiment(experimentId);
    if (!experiment) throw new AssistantNotFoundError("Agent");
    return experiment;
  }

  private async environmentKey(organizationId: string, environment: string): Promise<string> {
    const found = (await this.registry.listEnvironments(organizationId)).find((e) => e.key === environment.toLowerCase());
    if (!found) throw new ValidationError("Invalid approval", { environment: "Unknown environment" });
    return found.key;
  }

  /** La ficha prerrellenada con lo que hay ahora, para que quien firma la revise. No guarda nada. */
  async draft(experimentId: string, environment: string): Promise<ScopeInput & { observation: Observation }> {
    const experiment = await this.experiment(experimentId);
    const key = await this.environmentKey(experiment.organizationId, environment);
    const to = this.now();
    const [observation, connections, runs] = await Promise.all([
      this.observations.observe({ experimentId, serviceName: experiment.serviceName }, key, new Date(to.getTime() - DRAFT_WINDOW_MS), to),
      this.registry.listConnections(experimentId),
      this.identity.listRunsForExperiment(experimentId),
    ]);
    const latest = new Map<string, number>();
    for (const p of observation.prompts) latest.set(p.name, Math.max(p.version, latest.get(p.name) ?? 0));
    const run = runs.filter((r) => r.status === "completed").sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
    return {
      environment: key,
      prompts: [...latest].map(([name, version]) => ({ name, version })),
      models: observation.models.map((m) => m.name),
      connections: connections.filter((c) => c.status === "approved").map((c) => ({ kind: c.kind, name: c.name, via: c.via })),
      evaluationRunId: run?.id ?? null,
      note: "",
      observation,
    };
  }

  async approve(experimentId: string, input: ScopeInput, approver: { id: string; email: string }): Promise<ApprovedScope> {
    validateScopeInput(input);
    const experiment = await this.experiment(experimentId);
    const environment = await this.environmentKey(experiment.organizationId, input.environment);

    const prompts: ScopeContent["prompts"] = [];
    for (const p of input.prompts) {
      // un prompt que no está en el registro se puede aprobar por nombre; uno registrado, solo con una versión que exista
      const registered = await this.prompts.findByName(experiment.organizationId, p.name);
      if (registered && !(await this.prompts.getVersion(registered.id, p.version))) {
        throw new ValidationError("Invalid approval", { prompts: `Version ${p.version} of "${p.name}" does not exist` });
      }
      prompts.push({ name: p.name, version: p.version, promptId: registered?.id ?? null });
    }

    let evaluation: ScopeContent["evaluation"] = null;
    if (input.evaluationRunId) {
      const run = (await this.identity.listRunsForExperiment(experimentId)).find((r) => r.id === input.evaluationRunId);
      if (!run) throw new ValidationError("Invalid approval", { evaluationRunId: "Unknown evaluation run" });
      evaluation = { runId: run.id, name: run.name, datasetId: run.datasetId, revision: run.revision, itemCount: run.itemCount, createdAt: run.createdAt };
    }

    const content: ScopeContent = {
      experimentId,
      environment,
      approvedBy: { id: approver.id, email: approver.email },
      approvedAt: this.now().toISOString(),
      prompts,
      models: [...new Set(input.models)],
      connections: input.connections.map((c) => ({ kind: c.kind, name: c.name, via: c.via })),
      evaluation,
      note: input.note,
    };
    const contentText = canonicalJson(content);
    return this.scopes.create({ experimentId, environment, contentText, hash: hashContent(contentText), approvedBy: approver.id });
  }

  list(experimentId: string): Promise<ApprovedScope[]> {
    return this.scopes.list(experimentId);
  }

  findings(experimentIds: string[], limit = 100): Promise<ScopeFinding[]> {
    return experimentIds.length ? this.scopes.listFindings(experimentIds, limit) : Promise.resolve([]);
  }

  private async compare(scope: ApprovedScope, serviceName: string, history: ApprovedScope[]): Promise<EnvironmentCheck> {
    const to = this.now();
    const from = new Date(Math.max(to.getTime() - CHECK_WINDOW_MS, new Date(scope.createdAt).getTime()));
    const seen = await this.observations.observe({ experimentId: scope.experimentId, serviceName }, scope.environment, from, to);
    const earlier = history.filter((s) => s.id !== scope.id && s.environment === scope.environment && !s.mutatedAt && !integrityProblem(s)).map((s) => s.content);
    return { ...compareScope(scope.content, seen, earlier), scope, from: from.toISOString(), to: to.toISOString() };
  }

  /** La comparación de ahora, sin guardar nada. null si nadie ha firmado ficha para ese entorno. */
  async check(experimentId: string, environment: string): Promise<EnvironmentCheck | null> {
    const experiment = await this.experiment(experimentId);
    const history = await this.scopes.list(experimentId);
    const current = history.find((s) => !s.supersededAt && s.environment === environment.toLowerCase());
    return current && !current.mutatedAt ? this.compare(current, experiment.serviceName, history) : null;
  }

  /** «Comprobar ahora»: revisa la integridad de las fichas del agente, compara y guarda los hallazgos. */
  async checkAndRecord(experimentId: string): Promise<{ checks: EnvironmentCheck[]; newFindings: number }> {
    const experiment = await this.experiment(experimentId);
    await this.audit(await this.scopes.list(experimentId), experiment.organizationId);
    const history = await this.scopes.list(experimentId);
    const checks: EnvironmentCheck[] = [];
    let newFindings = 0;
    for (const scope of history.filter((s) => !s.supersededAt && !s.mutatedAt)) {
      const check = await this.compare(scope, experiment.serviceName, history);
      newFindings += await this.scopes.recordFindings(findingsOf(scope, check));
      checks.push(check);
    }
    return { checks, newFindings };
  }

  /** La pasada periódica sobre todas las fichas vigentes. Un fallo en un agente no para los demás. */
  async checkAll(): Promise<{ scopes: number; findings: number; failed: number }> {
    const summary = { scopes: 0, findings: 0, failed: 0 };
    for (const scope of await this.scopes.listCurrent()) {
      if (scope.mutatedAt) continue;
      try {
        const check = await this.compare(scope, scope.serviceName, await this.scopes.list(scope.experimentId));
        summary.findings += await this.scopes.recordFindings(findingsOf(scope, check));
        summary.scopes += 1;
      } catch (error) {
        summary.failed += 1;
        console.error(`[scope-check] experiment ${scope.experimentId}:`, error);
      }
    }
    return summary;
  }

  /** Cadencia de auditoría: recalcula el hash y resuelve las referencias de todas las fichas. */
  async auditAll(): Promise<{ audited: number; mutated: number }> {
    const all = await this.scopes.listAll();
    const organizations = new Map<string, string>();
    let mutated = 0;
    for (const scope of all) {
      let organizationId = organizations.get(scope.experimentId);
      if (!organizationId) {
        organizationId = (await this.experiment(scope.experimentId)).organizationId;
        organizations.set(scope.experimentId, organizationId);
      }
      mutated += await this.audit([scope], organizationId);
    }
    return { audited: all.length, mutated };
  }

  /** Marca como mutadas (para siempre) las que ya no son lo que se firmó, con un hallazgo por cada una. */
  private async audit(scopes: ApprovedScope[], organizationId: string): Promise<number> {
    let mutated = 0;
    for (const scope of scopes) {
      if (scope.mutatedAt) continue;
      const reason = integrityProblem(scope) ?? (await this.brokenPointer(scope, organizationId));
      if (!reason) continue;
      const at = this.now();
      await this.scopes.markMutated(scope.id, reason, at);
      await this.scopes.recordFindings([
        { scopeId: scope.id, experimentId: scope.experimentId, environment: scope.environment, kind: "mutation", subject: "mutation-after-landing", approved: scope.hash, observed: reason, traceId: null, firstSeenAt: at.toISOString() },
      ]);
      mutated += 1;
    }
    return mutated;
  }

  private async brokenPointer(scope: ApprovedScope, organizationId: string): Promise<string | null> {
    for (const p of scope.content.prompts) {
      if (p.promptId && !(await this.prompts.getVersion(p.promptId, p.version))) return `Prompt "${p.name}" v${p.version} no longer resolves`;
    }
    const run = scope.content.evaluation;
    if (run && !(await this.identity.listRunsForExperiment(scope.experimentId)).some((r) => r.id === run.runId)) return `Evaluation run "${run.name}" no longer resolves`;
    return null;
  }
}
