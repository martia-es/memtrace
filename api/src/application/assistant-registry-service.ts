import { validateRecipients } from "@/domain/alert";
import type { AssistantRegistryRepository } from "@/application/ports/assistant-registry-repository";
import type { ChatClient } from "@/application/ports/chat-client";
import type { HealthProber } from "@/application/ports/health-prober";
import {
  MAX_CHAT_MESSAGE_LENGTH,
  buildChatRequest,
  parseChatResponse,
  resolveChatUrl,
  resolveHealthUrl,
  validateChatConfig,
  validateDeclaredConnection,
  validateDeploymentPatch,
  validateNewDeployment,
  validateNewGrant,
  validateRepoConfig,
  type AccessGrant,
  type AssistantPerson,
  type AssistantCard,
  type AssistantPatch,
  type Connection,
  type ConnectionStatus,
  type ConnectionWithUsage,
  type DeclaredConnection,
  type Deployment,
  type DeploymentPatch,
  type Environment,
  type HealthCheck,
  type HealthStatus,
  type NewDeployment,
  type NewGrant,
  type ObservedConnection,
  type PendingConnection,
  type ConnectionSpans,
  observedFrom,
  type ProbeResult,
  type ProbeTarget,
} from "@/domain/assistant-registry";
import { isLowering, validateRiskInput, type RiskInput } from "@/domain/risk";
import { AssistantForbiddenError, AssistantInvariantError, AssistantNotFoundError, AssistantUpstreamError, ValidationError } from "@/domain/errors";

/** Uso de tools observado en trazas (ClickHouse). Puerto propio para no acoplar el registro al repositorio de trazas. */
export interface ToolUsageSource {
  /** tools, servidores MCP y agentes nombrados por los spans del rango */
  connectionSpans(scope: { experimentId: string; serviceName: string }, from: Date, to: Date): Promise<ConnectionSpans[]>;
  toolUsage(scope: { experimentId: string; serviceName: string }, from: Date, to: Date): Promise<Array<{ tool: string; calls: number; errors: number; mcpServer?: string | null }>>;
}

const DAY_MS = 86_400_000;
/** Ventana con la que se mide el uso y se sincronizan las conexiones observadas. */
export const OBSERVATION_WINDOW_DAYS = 7;
/** Tiempo mínimo entre dos comprobaciones manuales del mismo despliegue. */
export const MIN_RECHECK_SECONDS = 10;
/** Historial de sondeos que se conserva. */
export const HEALTH_RETENTION_DAYS = 30;

/** Casos de uso del registro de asistentes (ADR-053). La autorización se comprueba en las rutas con permisos. */
export class AssistantRegistryService {
  constructor(
    private readonly repo: AssistantRegistryRepository,
    private readonly toolUsage: ToolUsageSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  listEnvironments(organizationId: string): Promise<Environment[]> {
    return this.repo.listEnvironments(organizationId);
  }

  listCatalog(organizationId: string): Promise<AssistantCard[]> {
    return this.repo.listCatalog(organizationId);
  }

  async getCard(experimentId: string): Promise<AssistantCard> {
    const card = await this.repo.getCard(experimentId);
    if (!card) throw new AssistantNotFoundError("Agent");
    return card;
  }

  async update(experimentId: string, patch: AssistantPatch): Promise<AssistantCard> {
    if (patch.chat) validateChatConfig(patch.chat);
    if (patch.repo) validateRepoConfig(patch.repo);
    const card = await this.repo.update(experimentId, patch);
    if (!card) throw new AssistantNotFoundError("Assistant");
    return card;
  }

  /**
   * Clasifica el riesgo del agente (ADR-102). Bajar el nivel exige `canLower` (administrar la organización): quien está
   * sujeto a los requisitos de un nivel no puede quitárselos. Devuelve la ficha y el nivel anterior, para la auditoría.
   */
  async classifyRisk(experimentId: string, input: RiskInput, actor: { id: string; canLower: boolean }): Promise<{ card: AssistantCard; previous: RiskInput["level"] | null }> {
    validateRiskInput(input);
    const previous = (await this.getCard(experimentId)).risk.level;
    if (isLowering(previous, input.level) && !actor.canLower) {
      throw new AssistantForbiddenError("Only an organization admin can lower the risk level of an agent");
    }
    const card = await this.repo.setRisk(experimentId, input, actor.id, this.now());
    if (!card) throw new AssistantNotFoundError("Agent");
    return { card, previous };
  }

  // ── Despliegues ─────────────────────────────────────────────────────────────────────────────────────────────

  async createDeployment(experimentId: string, input: NewDeployment): Promise<Deployment> {
    validateNewDeployment(input);
    await this.getCard(experimentId);
    return this.repo.createDeployment(experimentId, input);
  }

  async updateDeployment(experimentId: string, deploymentId: string, patch: DeploymentPatch): Promise<Deployment> {
    validateDeploymentPatch(patch);
    const deployment = await this.repo.updateDeployment(experimentId, deploymentId, patch);
    if (!deployment) throw new AssistantNotFoundError("Deployment");
    return deployment;
  }

  async deleteDeployment(experimentId: string, deploymentId: string): Promise<void> {
    if (!(await this.repo.deleteDeployment(experimentId, deploymentId))) throw new AssistantNotFoundError("Deployment");
  }

  async healthHistory(experimentId: string, deploymentId: string, hours: number, limit: number): Promise<HealthCheck[]> {
    const since = new Date(this.now().getTime() - hours * 3_600_000);
    const checks = await this.repo.listHealthChecks(experimentId, deploymentId, since, limit);
    if (!checks) throw new AssistantNotFoundError("Deployment");
    return checks;
  }

  // ── Sondeo (lo usa el worker) ───────────────────────────────────────────────────────────────────────────────

  /**
   * «Comprobar ahora»: sondea un despliegue en este momento. Si ya se comprobó hace menos de `MIN_RECHECK_SECONDS` se
   * devuelve tal cual, para que el botón no sirva para martillear la API del asistente.
   */
  async probeNow(experimentId: string, deploymentId: string, prober: HealthProber): Promise<Deployment> {
    const deployment = await this.repo.getDeployment(experimentId, deploymentId);
    if (!deployment) throw new AssistantNotFoundError("Deployment");
    const recent = deployment.healthCheckedAt !== null && this.now().getTime() - new Date(deployment.healthCheckedAt).getTime() < MIN_RECHECK_SECONDS * 1000;
    if (recent) return deployment;
    await this.repo.recordProbe(deploymentId, await prober.probe(resolveHealthUrl(deployment)), this.now());
    return (await this.repo.getDeployment(experimentId, deploymentId))!;
  }

  /**
   * Habla con el agente en un entorno (ADR-055): URL = host del despliegue + path del agente, mensaje traducido a su
   * contrato. Solo se admiten despliegues sin autenticación: MemTrace no guarda credenciales de los asistentes.
   */
  async chat(experimentId: string, deploymentId: string, input: { message: string; sessionId: string | null; headers?: Record<string, string> }, client: ChatClient): Promise<{ reply: string; sessionId: string | null; traceId: string | null; latencyMs: number }> {
    const message = input.message.trim();
    if (message === "" || message.length > MAX_CHAT_MESSAGE_LENGTH) throw new ValidationError("Invalid message", { message: `Must be 1-${MAX_CHAT_MESSAGE_LENGTH} characters` });
    const card = await this.getCard(experimentId);
    const deployment = await this.repo.getDeployment(experimentId, deploymentId);
    if (!deployment) throw new AssistantNotFoundError("Deployment");
    if (!card.chat) throw new AssistantInvariantError("This agent has no chat endpoint configured");
    if (deployment.authMethod !== "none") throw new AssistantInvariantError("Chat is only available for deployments without authentication");

    const url = resolveChatUrl(deployment, card.chat);
    const body = buildChatRequest(card.chat, message, input.sessionId);
    const result = input.headers ? await client.send(url, body, input.headers) : await client.send(url, body);
    if (result.error !== null || result.httpStatus === null) throw new AssistantUpstreamError(`The agent did not respond: ${result.error ?? "no response"}`);
    if (result.httpStatus < 200 || result.httpStatus >= 300) throw new AssistantUpstreamError(`The agent answered with HTTP ${result.httpStatus}`);
    const parsed = parseChatResponse(card.chat, result.body);
    if (parsed.reply === null) throw new AssistantUpstreamError(`The agent's response has no text in "${card.chat.responseField}"`);
    return { reply: parsed.reply, sessionId: parsed.sessionId ?? input.sessionId, traceId: parsed.traceId, latencyMs: result.latencyMs ?? 0 };
  }

  dueProbes(limit: number): Promise<ProbeTarget[]> {
    return this.repo.listDueDeployments(this.now(), limit);
  }

  recordProbe(deploymentId: string, result: ProbeResult): Promise<{ previous: HealthStatus; current: HealthStatus } | null> {
    return this.repo.recordProbe(deploymentId, result, this.now());
  }

  pruneHealthHistory(): Promise<number> {
    return this.repo.pruneHealthChecks(new Date(this.now().getTime() - HEALTH_RETENTION_DAYS * DAY_MS));
  }

  // ── Conexiones ──────────────────────────────────────────────────────────────────────────────────────────────

  /** Conexiones registradas con el uso observado en `range` (por defecto los últimos 7 días): tools y servidores MCP (la suma de sus tools). Los agentes, la suma de los spans que los llaman. */
  async listConnections(experimentId: string, serviceName: string, range: { from?: Date; to?: Date } = {}): Promise<ConnectionWithUsage[]> {
    const to = range.to ?? this.now();
    const from = range.from ?? new Date(to.getTime() - OBSERVATION_WINDOW_DAYS * DAY_MS);
    if (from >= to) throw new ValidationError("`from` must be before `to`");
    const [connections, usage] = await Promise.all([
      this.repo.listConnections(experimentId),
      this.toolUsage.toolUsage({ experimentId, serviceName }, from, to),
    ]);
    // solo se consulta si hay agentes: el resto sale de las métricas agregadas
    const peers = connections.some((c) => c.kind === "agent") ? observedFrom(await this.toolUsage.connectionSpans({ experimentId, serviceName }, from, to)) : [];
    const byAgent = new Map(peers.filter((p) => p.kind === "agent").map((p) => [p.name, p]));
    const byTool = new Map(usage.map((u) => [u.tool, u]));
    const byServer = new Map<string, { calls: number; errors: number }>();
    for (const u of usage) {
      if (!u.mcpServer) continue;
      const total = byServer.get(u.mcpServer) ?? { calls: 0, errors: 0 };
      byServer.set(u.mcpServer, { calls: total.calls + u.calls, errors: total.errors + u.errors });
    }
    return connections.map((c) => {
      if (c.kind === "tool") {
        const u = byTool.get(c.name);
        return { ...c, usage: { calls: u?.calls ?? 0, errors: u?.errors ?? 0 } };
      }
      if (c.kind === "mcp_server") return { ...c, usage: byServer.get(c.name) ?? { calls: 0, errors: 0 } };
      const peer = byAgent.get(c.name);
      return { ...c, usage: { calls: peer?.calls ?? 0, errors: peer?.errors ?? 0 } };
    });
  }

  /** Registra en el catálogo las tools, los servidores MCP y los agentes vistos en trazas (nuevos como `pending`). Idempotente; lo llama también un job periódico. */
  async syncObservedConnections(experimentId: string, serviceName: string): Promise<{ observed: number }> {
    await this.getCard(experimentId);
    const to = this.now();
    const spans = await this.toolUsage.connectionSpans({ experimentId, serviceName }, new Date(to.getTime() - OBSERVATION_WINDOW_DAYS * DAY_MS), to);
    const seen: ObservedConnection[] = observedFrom(spans).map(({ errors: _errors, ...connection }) => connection);
    await this.repo.recordObservedConnections(experimentId, seen);
    return { observed: seen.length };
  }

  /** Sincroniza las conexiones observadas de todos los experimentos activos. Un fallo en uno (p. ej. ClickHouse) no detiene a los demás. */
  async syncAllObservedConnections(): Promise<{ experiments: number; observed: number; failed: number }> {
    const experiments = await this.repo.listActiveExperiments();
    let observed = 0;
    let failed = 0;
    for (const e of experiments) {
      try {
        observed += (await this.syncObservedConnections(e.experimentId, e.serviceName)).observed;
      } catch (error) {
        failed++;
        console.error(`[observed-sync] ${e.experimentId}:`, error);
      }
    }
    return { experiments: experiments.length, observed, failed };
  }

  /** Lo usado y sin decidir en los agentes que la persona puede leer, para la campana. */
  listPendingConnections(experimentIds: string[]): Promise<PendingConnection[]> {
    return this.repo.listPendingConnections(experimentIds);
  }

  getDriftRecipients(experimentId: string): Promise<string[]> {
    return this.repo.getDriftRecipients(experimentId);
  }

  async setDriftRecipients(experimentId: string, value: unknown): Promise<string[]> {
    const recipients = validateRecipients(value);
    await this.repo.setDriftRecipients(experimentId, recipients);
    return recipients;
  }

  async declareConnection(experimentId: string, input: DeclaredConnection): Promise<Connection> {
    validateDeclaredConnection(input);
    if (input.peerExperimentId === experimentId) throw new AssistantInvariantError("An assistant cannot be its own peer");
    await this.getCard(experimentId);
    return this.repo.declareConnection(experimentId, input);
  }

  async undeclareConnection(experimentId: string, connectionId: string): Promise<void> {
    if (!(await this.repo.undeclareConnection(experimentId, connectionId))) throw new AssistantNotFoundError("Connection");
  }

  /** `peerExperimentId`: el agente del catálogo con el que se corresponde uno visto en trazas; se indica al decidir. */
  async decideConnection(experimentId: string, connectionId: string, status: ConnectionStatus, decidedBy: string, note: string | null, peerExperimentId: string | null = null): Promise<Connection> {
    const connection = await this.repo.decideConnection(experimentId, connectionId, status, decidedBy, note, peerExperimentId);
    if (!connection) throw new AssistantNotFoundError("Connection");
    return connection;
  }

  // ── Accesos ─────────────────────────────────────────────────────────────────────────────────────────────────

  async listGrants(experimentId: string, deploymentId: string): Promise<AccessGrant[]> {
    const grants = await this.repo.listGrants(experimentId, deploymentId);
    if (!grants) throw new AssistantNotFoundError("Deployment");
    return grants;
  }

  async addGrant(experimentId: string, deploymentId: string, grant: NewGrant, createdBy: string): Promise<AccessGrant> {
    validateNewGrant(grant);
    const created = await this.repo.addGrant(experimentId, deploymentId, grant, createdBy);
    if (!created) throw new AssistantNotFoundError("Deployment");
    return created;
  }

  async searchPeople(experimentId: string, query: string, limit = 20): Promise<AssistantPerson[]> {
    const people = await this.repo.searchPeople(experimentId, query, Math.min(Math.max(limit, 1), 50));
    if (!people) throw new AssistantNotFoundError("Assistant");
    return people;
  }

  async removeGrant(experimentId: string, deploymentId: string, grantId: string): Promise<void> {
    if (!(await this.repo.removeGrant(experimentId, deploymentId, grantId))) throw new AssistantNotFoundError("Access grant");
  }
}
