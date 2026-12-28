import { SignInPolicyService } from "@/application/sign-in-policy-service";
import { parseAllowedDomains } from "@/domain/sign-in-policy";
import { ApiRateLimit, apiRateLimitsFromEnv } from "@/application/api-rate-limit";
import { MemoryRateCounter } from "@/application/memory-rate-counter";
import { RedisRateCounter } from "@/adapters/outbound/redis/redis-rate-counter";
/** Composition root: único sitio donde se eligen los adapters concretos y se lee el entorno. */
import { TraceQueryService } from "@/application/trace-query-service";
import { ReadCache } from "@/application/read-cache";
import { LiveFeedService } from "@/application/live-feed-service";
import type { QueryCache } from "@/application/ports/query-cache";
import { RedisQueryCache } from "@/adapters/outbound/redis/redis-query-cache";
import { InMemoryQueryCache } from "@/adapters/outbound/redis/in-memory-query-cache";
import { createHandlers, type Handlers } from "@/adapters/inbound/http/handlers";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { ClickHouseEpisodeRepository } from "@/adapters/outbound/clickhouse/clickhouse-episode-repository";
import { ClickHouseAnnotationRepository } from "@/adapters/outbound/clickhouse/clickhouse-annotation-repository";
import { ClickHouseScoreRepository } from "@/adapters/outbound/clickhouse/clickhouse-score-repository";
import { configFromEnv, createReadOnlyClient, createEvaluationWriteClient } from "@/adapters/outbound/clickhouse/client";
import { AuthorizationService } from "@/application/authorization-service";
import { AssistantRegistryService } from "@/application/assistant-registry-service";
import { ApprovedScopeService } from "@/application/approved-scope-service";
import { ClickHouseScopeObservationSource } from "@/adapters/outbound/clickhouse/clickhouse-scope-observation-source";
import { PostgresApprovedScopeRepository } from "@/adapters/outbound/postgres/postgres-approved-scope-repository";
import type { ChatClient } from "@/application/ports/chat-client";
import type { HealthProber } from "@/application/ports/health-prober";
import { OpenAiCompatibleLlmClient } from "@/adapters/outbound/http/openai-compatible-llm-client";
import { PostgresLlmSettingsRepository } from "@/adapters/outbound/postgres/postgres-llm-settings-repository";
import { DatasetGenerationService } from "@/application/dataset-generation-service";
import { HttpChatClient } from "@/adapters/outbound/http/http-chat-client";
import { HttpHealthProber } from "@/adapters/outbound/http/http-health-prober";
import { PostgresAssistantRegistryRepository } from "@/adapters/outbound/postgres/postgres-assistant-registry-repository";
import { AnnotationQueueService } from "@/application/annotation-queue-service";
import { PostgresAnnotationQueueRepository } from "@/adapters/outbound/postgres/postgres-annotation-queue-repository";
import { AgreementService } from "@/application/agreement-service";
import { AnnotationService } from "@/application/annotation-service";
import { EvaluatorTargetService } from "@/application/evaluator-target-service";
import { UserFeedbackService } from "@/application/user-feedback-service";
import { ClickHouseUserFeedbackRepository } from "@/adapters/outbound/clickhouse/clickhouse-user-feedback-repository";
import { DatasetPromotionService } from "@/application/dataset-promotion-service";
import { EvaluationService } from "@/application/evaluation-service";
import { EvaluationNoiseService } from "@/application/evaluation-noise-service";
import { ExternalAccessService } from "@/application/external-access-service";
import { AuditService } from "@/application/audit-service";
import { PartnershipService } from "@/application/partnership-service";
import { AccessTokenService } from "@/application/access-token-service";
import { PostgresAccessTokenRepository } from "@/adapters/outbound/postgres/postgres-access-token-repository";
import type { ExternalIdentityRepository } from "@/application/ports/external-identity-repository";
import { PostgresExternalIdentityRepository } from "@/adapters/outbound/postgres/postgres-external-identity-repository";
import { PostgresAuditRepository } from "@/adapters/outbound/postgres/postgres-audit-repository";
import { PostgresPartnershipRepository } from "@/adapters/outbound/postgres/postgres-partnership-repository";
import type { IdentityRepository } from "@/application/ports/identity-repository";
import { DeployGateService } from "@/application/deploy-gate-service";
import type { CiDispatcher } from "@/application/ports/ci-dispatcher";
import { CiCredentialService } from "@/application/ci-credential-service";
import { AesSecretBox } from "@/adapters/outbound/crypto/aes-secret-box";
import { GitlabDispatcher } from "@/adapters/outbound/gitlab/gitlab-dispatcher";
import { PostgresCiCredentialRepository } from "@/adapters/outbound/postgres/postgres-ci-credential-repository";
import { RoutingCiDispatcher } from "@/adapters/outbound/routing-ci-dispatcher";
import { PrGateService } from "@/application/pr-gate-service";
import { DeployService } from "@/application/deploy-service";
import { GithubAppDispatcher, UnconfiguredDispatcher } from "@/adapters/outbound/github/github-app-dispatcher";
import { PostgresDeployRunRepository } from "@/adapters/outbound/postgres/postgres-deploy-run-repository";
import { PostgresChartCatalogRepository } from "@/adapters/outbound/postgres/postgres-chart-catalog-repository";
import { PostgresApprovalRepository } from "@/adapters/outbound/postgres/postgres-approval-repository";
import { PostgresPromptRepository } from "@/adapters/outbound/postgres/postgres-prompt-repository";
import { PromptService } from "@/application/prompt-service";
import { AgentSecurityService } from "@/application/agent-security-service";
import { CostSplitService } from "@/application/cost-split-service";
import { PromptEvidenceService } from "@/application/prompt-evidence-service";
import { FailureFunnelService } from "@/application/failure-funnel-service";
import { PromptFailureService } from "@/application/prompt-failure-service";
import { PromptMapService } from "@/application/prompt-map-service";
import { ChartCatalogService } from "@/application/chart-catalog-service";
import { LessonService } from "@/application/lesson-service";
import { LessonEffectService } from "@/application/lesson-effect-service";
import { PostgresLessonEffectRepository } from "@/adapters/outbound/postgres/postgres-lesson-effect-repository";
import { ClickHouseLessonOutcomeReader } from "@/adapters/outbound/clickhouse/clickhouse-lesson-outcome-reader";
import { LessonDraftService } from "@/application/lesson-draft-service";
import { PostgresLessonRepository } from "@/adapters/outbound/postgres/postgres-lesson-repository";
import { MAX_RETENTION_DAYS } from "@/domain/retention";
import { DemoLoginService } from "@/application/demo/demo-login-service";
import { PostgresDemoSessionRepository } from "@/adapters/outbound/postgres/postgres-demo-session-repository";
import { ClickHouseTraceCounter } from "@/adapters/outbound/clickhouse/clickhouse-trace-counter";
import { RetentionService } from "@/application/retention-service";
import { ModelQualityService } from "@/application/model-quality-service";
import { PostgresModelQualityRepository } from "@/adapters/outbound/postgres/postgres-model-quality-repository";
import { ExportService } from "@/application/export-service";
import { AlertService } from "@/application/alert-service";
import { PostgresAlertRepository } from "@/adapters/outbound/postgres/postgres-alert-repository";
import { IncidentService } from "@/application/incident-service";
import { PostgresIncidentRepository } from "@/adapters/outbound/postgres/postgres-incident-repository";
import { ClickHouseDataExporter } from "@/adapters/outbound/clickhouse/clickhouse-data-exporter";
import { PostgresRetentionRepository } from "@/adapters/outbound/postgres/postgres-retention-repository";
import { ApprovalRuleResolver } from "@/application/approval-rules";
import { ApprovalService } from "@/application/approval-service";
import { PromptGateService } from "@/application/prompt-gate-service";
import { PromptPlaygroundService } from "@/application/prompt-playground-service";
import { ClickHouseSecurityEventRepository } from "@/adapters/outbound/clickhouse/clickhouse-security-event-repository";
import { ClickHouseCostSplitRepository } from "@/adapters/outbound/clickhouse/clickhouse-cost-split-repository";
import { ClickHousePromptEvidenceRepository } from "@/adapters/outbound/clickhouse/clickhouse-prompt-evidence-repository";
import { PostgresEvaluatorTargetRepository } from "@/adapters/outbound/postgres/postgres-evaluator-target-repository";
import { PostgresScoreConfigRepository } from "@/adapters/outbound/postgres/postgres-score-config-repository";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { configFromEnv as postgresConfigFromEnv, createPool } from "@/adapters/outbound/postgres/client";
import type { Pool } from "pg";
import type { EmailSender } from "@/application/ports/email-sender";
import { PostgresAvatarRepository } from "@/adapters/outbound/postgres/postgres-avatar-repository";
import { AvatarService } from "@/application/avatar-service";
import { PostgresAppearanceRepository } from "@/adapters/outbound/postgres/postgres-appearance-repository";
import { AppearanceService } from "@/application/appearance-service";
import { NoopEmailSender, ResendEmailSender } from "@/adapters/outbound/email/resend-email-sender";

// En `next dev` los módulos se recargan: el contenedor se cachea en globalThis para no abrir conexiones nuevas
const globalForContainer = globalThis as unknown as {
  __memtraceHandlers?: Handlers;
  __memtraceTraceQueryService?: TraceQueryService;
  __memtraceQueryCache?: QueryCache;
  __memtraceApiRateLimit?: ApiRateLimit;
  __memtraceLiveFeed?: LiveFeedService;
  __memtraceTraceRepository?: ClickHouseTraceRepository;
  __memtraceIdentity?: { identityRepository: IdentityRepository; authorizationService: AuthorizationService; emailSender: EmailSender };
  __memtracePartnerships?: PartnershipService;
  __memtraceAccessTokens?: AccessTokenService;
  __memtraceExternalAccess?: { externalRepository: ExternalIdentityRepository; externalAccessService: ExternalAccessService };
  __memtraceEvaluation?: EvaluationService;
  __memtraceEvaluationNoise?: EvaluationNoiseService;
  __memtraceScoreRepository?: ClickHouseScoreRepository;
  __memtracePostgresPool?: Pool;
  __memtraceAnnotation?: AnnotationService;
  __memtraceEvaluatorTargets?: EvaluatorTargetService;
  __memtraceUserFeedback?: UserFeedbackService;
  __memtraceAnnotationQueue?: AnnotationQueueService;
  __memtraceAgreement?: AgreementService;
  __memtracePromotion?: DatasetPromotionService;
  __memtraceAssistantRegistry?: AssistantRegistryService;
  __memtraceApprovedScopes?: ApprovedScopeService;
  __memtraceDeployGate?: DeployGateService;
  __memtracePrGate?: PrGateService;
  __memtraceCiDispatcher?: CiDispatcher;
  __memtraceDeployRuns?: PostgresDeployRunRepository;
  __memtraceDeploy?: DeployService;
  __memtraceCiCredentials?: CiCredentialService;
  __memtracePrompts?: PromptService;
  __memtraceChartCatalog?: ChartCatalogService;
  __memtraceLessons?: LessonService;
  __memtraceLessonEffects?: LessonEffectService;
  __memtraceAudit?: AuditService;
  __memtraceRetention?: RetentionService;
  __memtraceModelQuality?: ModelQualityService;
  __memtraceExport?: ExportService;
  __memtraceAlerts?: AlertService;
  __memtraceIncidents?: IncidentService;
  __memtraceApprovals?: ApprovalService;
  __memtraceApprovalRepository?: PostgresApprovalRepository;
  __memtracePromptEvidence?: PromptEvidenceService;
  __memtraceCostSplit?: CostSplitService;
  __memtraceAgentSecurity?: AgentSecurityService;
  __memtracePromptFailures?: PromptFailureService;
  __memtraceFailureFunnel?: FailureFunnelService;
  __memtracePromptGate?: PromptGateService;
  __memtracePromptMap?: PromptMapService;
  __memtracePromptPlayground?: PromptPlaygroundService;
  __memtracePromptEvidenceRepository?: ClickHousePromptEvidenceRepository;
  __memtracePromptRepository?: PostgresPromptRepository;
  __memtraceHealthProber?: HealthProber;
  __memtraceChatClient?: ChatClient;
};

/** Un único pool de Postgres compartido por identidad y score configs. */
function getPostgresPool(): Pool {
  if (!globalForContainer.__memtracePostgresPool) globalForContainer.__memtracePostgresPool = createPool(postgresConfigFromEnv());
  return globalForContainer.__memtracePostgresPool;
}

function getScoreRepository(): ClickHouseScoreRepository {
  if (!globalForContainer.__memtraceScoreRepository) {
    const config = configFromEnv();
    globalForContainer.__memtraceScoreRepository = new ClickHouseScoreRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database);
  }
  return globalForContainer.__memtraceScoreRepository;
}

function getTraceRepository(): ClickHouseTraceRepository {
  if (!globalForContainer.__memtraceTraceRepository) {
    const config = configFromEnv();
    globalForContainer.__memtraceTraceRepository = new ClickHouseTraceRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries);
  }
  return globalForContainer.__memtraceTraceRepository;
}

let lastCacheWarnMs = 0;
/** Un fallo de la caché no tumba nada, pero se deja rastro: como mucho un aviso por minuto para no llenar el log. */
function warnCacheFailure(operation: string): void {
  const nowMs = Date.now();
  if (nowMs - lastCacheWarnMs < 60_000) return;
  lastCacheWarnMs = nowMs;
  console.warn(`[read-cache] Redis no responde (${operation}): se consulta ClickHouse sin caché`);
}

/** `READ_CACHE=off` desactiva la caché y el single-flight: solo para medir «antes» en las pruebas de carga. */
/** Caché de consultas compartida (ADR-109): Redis si hay `REDIS_URL`; si no, memoria de esta copia (desarrollo y tests). */
export function getQueryCache(): QueryCache {
  if (!globalForContainer.__memtraceQueryCache) {
    const url = process.env.REDIS_URL;
    globalForContainer.__memtraceQueryCache = url ? new RedisQueryCache(url, warnCacheFailure) : new InMemoryQueryCache();
  }
  return globalForContainer.__memtraceQueryCache;
}

/** Límites de uso de la API (ADR-092): contador en Redis si hay `REDIS_URL`; si no, o si no responde, por réplica. */
export function getApiRateLimit(): ApiRateLimit {
  if (!globalForContainer.__memtraceApiRateLimit) {
    const memory = new MemoryRateCounter();
    const url = process.env.REDIS_URL;
    const counter = url ? new RedisRateCounter(url, memory, warnRateCounterFailure) : memory;
    globalForContainer.__memtraceApiRateLimit = new ApiRateLimit(counter, apiRateLimitsFromEnv(process.env));
  }
  return globalForContainer.__memtraceApiRateLimit;
}

let lastRateWarnMs = 0;
function warnRateCounterFailure(): void {
  const nowMs = Date.now();
  if (nowMs - lastRateWarnMs < 60_000) return;
  lastRateWarnMs = nowMs;
  console.warn("[rate-limit] Redis no responde: se cuenta en memoria, por réplica");
}

/** Avisos de datos nuevos para el SSE del dashboard (ADR-109): sube la versión de la caché cuando llegan spans. */
export function getLiveFeed(): LiveFeedService {
  if (!globalForContainer.__memtraceLiveFeed) {
    const cache = getQueryCache();
    globalForContainer.__memtraceLiveFeed = new LiveFeedService(getTraceRepository(), (experimentId) => cache.bump(experimentId));
  }
  return globalForContainer.__memtraceLiveFeed;
}

/** Compartido por `getHandlers` y por los sitios que necesitan llamar al servicio directamente (p.ej. el envío por email de un informe, ADR-035). */
export function getTraceQueryService(): TraceQueryService {
  if (!globalForContainer.__memtraceTraceQueryService) {
    globalForContainer.__memtraceTraceQueryService = new TraceQueryService(getTraceRepository(), Date.now, (service) => getRetentionLookup().daysFor(service), process.env.READ_CACHE === "off" ? undefined : new ReadCache(getQueryCache()));
  }
  return globalForContainer.__memtraceTraceQueryService;
}

export function getHandlers(): Handlers {
  if (!globalForContainer.__memtraceHandlers) {
    globalForContainer.__memtraceHandlers = createHandlers(getTraceQueryService());
  }
  return globalForContainer.__memtraceHandlers;
}

/** Relación partner entre organizaciones (ADR-091): una consultora opera a sus clientes con acceso opt-in por cliente. */
export function getPartnerships(): PartnershipService {
  if (!globalForContainer.__memtracePartnerships) {
    globalForContainer.__memtracePartnerships = new PartnershipService(new PostgresPartnershipRepository(getPostgresPool()), getAudit());
  }
  return globalForContainer.__memtracePartnerships;
}

/** Tokens de acceso personales (ADR-110): los usa el MCP. Cada persona gestiona solo los suyos. */
export function getAccessTokens(): AccessTokenService {
  if (!globalForContainer.__memtraceAccessTokens) {
    globalForContainer.__memtraceAccessTokens = new AccessTokenService(new PostgresAccessTokenRepository(getPostgresPool()));
  }
  return globalForContainer.__memtraceAccessTokens;
}

/** Demo login (Docker Compose demo): null unless MEMTRACE_DEMO_LOGIN=1, which only deploy/compose sets. */
export function getDemoLogin(): DemoLoginService | null {
  if (process.env.MEMTRACE_DEMO_LOGIN !== "1") return null;
  return new DemoLoginService(new PostgresDemoSessionRepository(getPostgresPool()));
}

/** Foto de perfil. */
export function getAvatars(): AvatarService {
  return new AvatarService(new PostgresAvatarRepository(getPostgresPool()));
}

/** Apariencia: avatar del asistente y preferencias de la persona (R6). */
export function getAppearance(): AppearanceService {
  return new AppearanceService(new PostgresAppearanceRepository(getPostgresPool()));
}

/** Quién puede iniciar sesión (ADR-052): filtro de dominios; sin `AUTH_ALLOWED_DOMAINS` entra cualquiera. */
export function getSignInPolicy(): SignInPolicyService {
  const domains = parseAllowedDomains(process.env.AUTH_ALLOWED_DOMAINS);
  return new SignInPolicyService(domains, new PostgresIdentityRepository(getPostgresPool()));
}

/** Identidad externa (ADR-052, fases B y C): mapeos de grupos, conciliación de membresías y SCIM. */
export function getExternalAccess(): { externalRepository: ExternalIdentityRepository; externalAccessService: ExternalAccessService } {
  if (!globalForContainer.__memtraceExternalAccess) {
    const externalRepository = new PostgresExternalIdentityRepository(getPostgresPool());
    globalForContainer.__memtraceExternalAccess = { externalRepository, externalAccessService: new ExternalAccessService(externalRepository) };
  }
  return globalForContainer.__memtraceExternalAccess;
}

export function getIdentity(): { identityRepository: IdentityRepository; authorizationService: AuthorizationService; emailSender: EmailSender } {
  if (!globalForContainer.__memtraceIdentity) {
    const identityRepository = new PostgresIdentityRepository(getPostgresPool());
    // Solo se usa al invitar a alguien sin cuenta; no debe romper el resto de la API si no está configurado.
    const resendApiKey = process.env.RESEND_API_KEY;
    const emailSender = resendApiKey
      ? new ResendEmailSender(resendApiKey, process.env.EMAIL_FROM ?? "MemTrace <invites@memtrace.local>")
      : new NoopEmailSender();
    globalForContainer.__memtraceIdentity = { identityRepository, authorizationService: new AuthorizationService(identityRepository), emailSender };
  }
  return globalForContainer.__memtraceIdentity;
}

export function getEvaluation(): EvaluationService {
  if (!globalForContainer.__memtraceEvaluation) {
    globalForContainer.__memtraceEvaluation = new EvaluationService(getIdentity().identityRepository, getScoreRepository());
  }
  return globalForContainer.__memtraceEvaluation;
}

/** Ruido de las evaluaciones y comparación de runs contra él (ADR-097). Solo lee. */
export function getEvaluationNoise(): EvaluationNoiseService {
  if (!globalForContainer.__memtraceEvaluationNoise) {
    globalForContainer.__memtraceEvaluationNoise = new EvaluationNoiseService(getIdentity().identityRepository, getScoreRepository());
  }
  return globalForContainer.__memtraceEvaluationNoise;
}

/** Para leer scores directamente (detalle de una ejecución) sin pasar por `EvaluationService`, que solo expone el caso de uso de escritura. */
export function getScores(): ClickHouseScoreRepository {
  return getScoreRepository();
}

/** Objetivos de pass rate por evaluador (ADR-108). La autorización (`evaluator:manage`) se comprueba en la ruta. */
export function getEvaluatorTargets(): EvaluatorTargetService {
  if (!globalForContainer.__memtraceEvaluatorTargets) {
    globalForContainer.__memtraceEvaluatorTargets = new EvaluatorTargetService(new PostgresEvaluatorTargetRepository(getPostgresPool()));
  }
  return globalForContainer.__memtraceEvaluatorTargets;
}

/** Anotación humana (ADR-036/037). La autorización de rol se comprueba en la ruta con `getIdentity().authorizationService`. */
export function getAnnotation(): AnnotationService {
  if (!globalForContainer.__memtraceAnnotation) {
    const config = configFromEnv();
    globalForContainer.__memtraceAnnotation = new AnnotationService(
      new PostgresScoreConfigRepository(getPostgresPool()),
      new ClickHouseAnnotationRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      getTraceRepository(),
      getScoreRepository(),
      getIdentity().identityRepository,
    );
  }
  return globalForContainer.__memtraceAnnotation;
}

/** Feedback del usuario final (ADR-062). Escribe en `user_feedback` con el mismo cliente acotado que las anotaciones. */
export function getUserFeedback(): UserFeedbackService {
  if (!globalForContainer.__memtraceUserFeedback) {
    const config = configFromEnv();
    globalForContainer.__memtraceUserFeedback = new UserFeedbackService(
      new ClickHouseUserFeedbackRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      new ClickHouseAnnotationRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      new PostgresScoreConfigRepository(getPostgresPool()),
      getTraceRepository(),
    );
  }
  return globalForContainer.__memtraceUserFeedback;
}

/** Colas de anotación (ADR-039). Comparte repositorios con `getAnnotation`: las etiquetas van al mismo almacén. */
export function getAnnotationQueues(): AnnotationQueueService {
  if (!globalForContainer.__memtraceAnnotationQueue) {
    const config = configFromEnv();
    globalForContainer.__memtraceAnnotationQueue = new AnnotationQueueService(
      new PostgresAnnotationQueueRepository(getPostgresPool()),
      new PostgresScoreConfigRepository(getPostgresPool()),
      new ClickHouseAnnotationRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      getTraceRepository(),
      getIdentity().identityRepository,
      undefined,
      undefined,
      new ClickHouseEpisodeRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
    );
  }
  return globalForContainer.__memtraceAnnotationQueue;
}

/** Acuerdo juez-humano e inter-anotador (ADR-040). Solo lectura: no escribe en ninguna tabla. */
export function getAgreement(): AgreementService {
  if (!globalForContainer.__memtraceAgreement) {
    const config = configFromEnv();
    globalForContainer.__memtraceAgreement = new AgreementService(
      getIdentity().identityRepository,
      getScoreRepository(),
      new ClickHouseAnnotationRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      new PostgresAnnotationQueueRepository(getPostgresPool()),
    );
  }
  return globalForContainer.__memtraceAgreement;
}

/** Promoción de trazas a items de dataset (ADR-038). Lee trazas y anotaciones de ClickHouse y escribe solo en PostgreSQL. */
export function getDatasetPromotion(): DatasetPromotionService {
  if (!globalForContainer.__memtracePromotion) {
    const config = configFromEnv();
    globalForContainer.__memtracePromotion = new DatasetPromotionService(
      getIdentity().identityRepository,
      getTraceRepository(),
      new ClickHouseAnnotationRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      undefined,
      new PostgresAnnotationQueueRepository(getPostgresPool()),
    );
  }
  return globalForContainer.__memtracePromotion;
}

/** Registro de asistentes (ADR-053). El uso de tools observado viene del servicio de consulta de trazas. */
export function getAssistantRegistry(): AssistantRegistryService {
  if (!globalForContainer.__memtraceAssistantRegistry) {
    const traces = getTraceQueryService();
    globalForContainer.__memtraceAssistantRegistry = new AssistantRegistryService(new PostgresAssistantRegistryRepository(getPostgresPool()), {
      toolUsage: async (scope, from, to) => (await traces.getOverview({ scope, from, to })).byTool,
      connectionSpans: (scope, from, to) => traces.getConnectionSpans(scope, from, to),
    });
  }
  return globalForContainer.__memtraceAssistantRegistry;
}

/** Declarado contra desplegado (ADR-113). */
export function getApprovedScopes(): ApprovedScopeService {
  if (!globalForContainer.__memtraceApprovedScopes) {
    const config = configFromEnv();
    globalForContainer.__memtraceApprovedScopes = new ApprovedScopeService(
      new PostgresApprovedScopeRepository(getPostgresPool()),
      new ClickHouseScopeObservationSource(createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      getIdentity().identityRepository,
      new PostgresAssistantRegistryRepository(getPostgresPool()),
      getPromptRepository(),
    );
  }
  return globalForContainer.__memtraceApprovedScopes;
}

/** Gate de despliegue (ADR-064): solo lee runs, scores y objetivos de evaluador (ADR-108). */
export function getDeployGate(): DeployGateService {
  if (!globalForContainer.__memtraceDeployGate) {
    globalForContainer.__memtraceDeployGate = new DeployGateService(
      getIdentity().identityRepository,
      getScoreRepository(),
      new PostgresEvaluatorTargetRepository(getPostgresPool()),
      (experimentId) => getDeployRuns().succeededShas(experimentId),
    );
  }
  return globalForContainer.__memtraceDeployGate;
}

function getDeployRuns(): PostgresDeployRunRepository {
  if (!globalForContainer.__memtraceDeployRuns) globalForContainer.__memtraceDeployRuns = new PostgresDeployRunRepository(getPostgresPool());
  return globalForContainer.__memtraceDeployRuns;
}

/** Despliegue desde MemTrace (ADR-064). Sin GitHub App en el entorno, el servicio existe pero responde 503 al lanzar. */
export function getDeploy(): DeployService {
  if (!globalForContainer.__memtraceDeploy) {
    globalForContainer.__memtraceDeploy = new DeployService(getAssistantRegistry(), getDeployGate(), getDeployRuns(), getCiDispatcher());
  }
  return globalForContainer.__memtraceDeploy;
}

/** Tokens de GitLab por agente, cifrados con `MEMTRACE_SECRETS_KEY` (ADR-064). */
export function getCiCredentials(): CiCredentialService {
  if (!globalForContainer.__memtraceCiCredentials) {
    globalForContainer.__memtraceCiCredentials = new CiCredentialService(
      getAssistantRegistry(),
      new PostgresCiCredentialRepository(getPostgresPool()),
      new AesSecretBox(process.env.MEMTRACE_SECRETS_KEY),
    );
  }
  return globalForContainer.__memtraceCiCredentials;
}

/** El cliente del CI del repo del agente: GitHub (App del servidor; sin ella responde 503) o GitLab (token del agente). */
function getCiDispatcher(): CiDispatcher {
  if (!globalForContainer.__memtraceCiDispatcher) {
    const appId = process.env.GITHUB_APP_ID;
    const privateKey = process.env.GITHUB_APP_PRIVATE_KEY;
    const github = appId && privateKey ? new GithubAppDispatcher({ appId, privateKey }) : new UnconfiguredDispatcher();
    const gitlab = new GitlabDispatcher((experimentId, repoUrl) => getCiCredentials().token(experimentId, repoUrl));
    globalForContainer.__memtraceCiDispatcher = new RoutingCiDispatcher(github, gitlab);
  }
  return globalForContainer.__memtraceCiDispatcher;
}

/** Gate de evaluación en el PR (ADR-064, fase 3): publica el veredicto del commit evaluado como check run. */
export function getPrGate(): PrGateService {
  if (!globalForContainer.__memtracePrGate) {
    const appUrl = process.env.APP_URL ?? process.env.AUTH_URL ?? "http://localhost:3000";
    globalForContainer.__memtracePrGate = new PrGateService(getAssistantRegistry(), getDeployGate(), getCiDispatcher(), appUrl);
  }
  return globalForContainer.__memtracePrGate;
}

function getPromptRepository(): PostgresPromptRepository {
  if (!globalForContainer.__memtracePromptRepository) globalForContainer.__memtracePromptRepository = new PostgresPromptRepository(getPostgresPool());
  return globalForContainer.__memtracePromptRepository;
}

function getPromptEvidenceRepository(): ClickHousePromptEvidenceRepository {
  if (!globalForContainer.__memtracePromptEvidenceRepository) {
    const config = configFromEnv();
    globalForContainer.__memtracePromptEvidenceRepository = new ClickHousePromptEvidenceRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries);
  }
  return globalForContainer.__memtracePromptEvidenceRepository;
}

/** Gate de promoción de prompts y su política (ADR-070): evaluaciones de la versión, agregados y objetivos de las score configs. */
export function getPromptGate(): PromptGateService {
  if (!globalForContainer.__memtracePromptGate) {
    globalForContainer.__memtracePromptGate = new PromptGateService(
      getPromptRepository(),
      getIdentity().identityRepository,
      getScoreRepository(),
      new PostgresEvaluatorTargetRepository(getPostgresPool()),
      getPromptEvidenceRepository(),
    );
  }
  return globalForContainer.__memtracePromptGate;
}

/** Catálogo de datos de las Custom charts: nombres y visibilidad de pasos y atributos por experimento (ADR-078). */
/** Registro de auditoría (ADR-084). Quien lee (`audit:read`) y quien escribe son la misma instancia. */
export function getAudit(): AuditService {
  if (!globalForContainer.__memtraceAudit) globalForContainer.__memtraceAudit = new AuditService(new PostgresAuditRepository(getPostgresPool()));
  return globalForContainer.__memtraceAudit;
}

/** Plazos de retención por nivel de riesgo (ADR-084, ADR-102). La API solo los cambia; el borrado lo hace el CronJob `retention-purge`, que lleva su propio cliente. */
export function getRetention(): RetentionService {
  if (!globalForContainer.__memtraceRetention) {
    const config = configFromEnv();
    // el contador solo lee (cliente de solo lectura): la API sigue sin poder borrar (ADR-084)
    globalForContainer.__memtraceRetention = new RetentionService(new PostgresRetentionRepository(getPostgresPool()), getAudit(), undefined, new ClickHouseTraceCounter(createReadOnlyClient(config), config.database));
  }
  return globalForContainer.__memtraceRetention;
}

/** Calidad por modelo de Arena y las decisiones de cada organización sobre las coincidencias (ADR-025). */
export function getModelQuality(): ModelQualityService {
  if (!globalForContainer.__memtraceModelQuality) {
    globalForContainer.__memtraceModelQuality = new ModelQualityService(getTraceRepository(), new PostgresModelQualityRepository(getPostgresPool()), getAudit());
  }
  return globalForContainer.__memtraceModelQuality;
}

/**
 * Días de retención efectivos de un servicio, con una caché corta: se consulta en cada vista de errores y un cambio de plazo
 * puede tardar un minuto en notarse. Si el servicio no es de ningún experimento (o Postgres falla) vale el techo, que es el
 * comportamiento anterior a este cambio: no se oculta ninguna comparación por un fallo de la consulta.
 */
export function getRetentionLookup(): { daysFor(service?: string): Promise<number> } {
  const cache = new Map<string, { atMs: number; days: number }>();
  const repo = new PostgresRetentionRepository(getPostgresPool());
  return {
    async daysFor(service) {
      const key = service ?? "";
      const hit = cache.get(key);
      if (hit && Date.now() - hit.atMs < 60_000) return hit.days;
      const days = await repo.effectiveDaysForService(service).then((d) => d ?? MAX_RETENTION_DAYS, () => MAX_RETENTION_DAYS);
      cache.set(key, { atMs: Date.now(), days });
      return days;
    },
  };
}

/** Alertas y presupuestos de coste (ADR-086). La evaluación periódica la hace el CronJob `alerts-evaluate`, con su propia raíz de composición. */
export function getAlerts(): AlertService {
  if (!globalForContainer.__memtraceAlerts) {
    const { identityRepository } = getIdentity();
    globalForContainer.__memtraceAlerts = new AlertService(
      new PostgresAlertRepository(getPostgresPool()),
      getAudit(),
      async (experimentId) => (await identityRepository.listCustomMetrics(experimentId)).map((m) => ({ id: m.id, definition: m.definition })),
    );
  }
  return globalForContainer.__memtraceAlerts;
}

/** Incidentes graves (ADR-112). Los avisos de plazo los manda el CronJob de alertas. */
export function getIncidents(): IncidentService {
  if (!globalForContainer.__memtraceIncidents) {
    const { identityRepository } = getIdentity();
    const alerts = new PostgresAlertRepository(getPostgresPool());
    globalForContainer.__memtraceIncidents = new IncidentService({
      repo: new PostgresIncidentRepository(getPostgresPool()),
      audit: getAudit(),
      experimentsFor: (userId) => identityRepository.listExperimentsForUser(userId),
      alertName: async (experimentId, ruleId) => (await alerts.getRule(experimentId, ruleId))?.name ?? null,
    });
  }
  return globalForContainer.__memtraceIncidents;
}

/** Exportación de datos de un experimento (ADR-084). Lee con el cliente de solo lectura; la autorización (`data:export`) la decide la ruta. */
export function getExport(): ExportService {
  if (!globalForContainer.__memtraceExport) {
    const config = configFromEnv();
    globalForContainer.__memtraceExport = new ExportService(new ClickHouseDataExporter(createReadOnlyClient(config), config.database, config.maxConcurrentQueries), getAudit());
  }
  return globalForContainer.__memtraceExport;
}

/** Lecciones de Mem (ADR-104): lo que una persona decide sobre lo que el agente debe aprender de sus fallos. */
export function getLessons(): LessonService {
  if (!globalForContainer.__memtraceLessons) globalForContainer.__memtraceLessons = new LessonService(new PostgresLessonRepository(getPostgresPool()));
  return globalForContainer.__memtraceLessons;
}

export function getLessonEffects(): LessonEffectService {
  if (!globalForContainer.__memtraceLessonEffects) {
    const config = configFromEnv();
    const identity = new PostgresIdentityRepository(getPostgresPool());
    globalForContainer.__memtraceLessonEffects = new LessonEffectService(
      new PostgresLessonEffectRepository(getPostgresPool()),
      new ClickHouseLessonOutcomeReader(createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      async (experimentId) => {
        const found = await identity.getExperiment(experimentId);
        return found ? { experimentId: found.id, serviceName: found.serviceName } : null;
      },
    );
  }
  return globalForContainer.__memtraceLessonEffects;
}

export function getChartCatalog(): ChartCatalogService {
  if (!globalForContainer.__memtraceChartCatalog) globalForContainer.__memtraceChartCatalog = new ChartCatalogService(new PostgresChartCatalogRepository(getPostgresPool()));
  return globalForContainer.__memtraceChartCatalog;
}

function getApprovalRepository(): PostgresApprovalRepository {
  if (!globalForContainer.__memtraceApprovalRepository) globalForContainer.__memtraceApprovalRepository = new PostgresApprovalRepository(getPostgresPool());
  return globalForContainer.__memtraceApprovalRepository;
}

/** Aprobaciones de prompts (ADR-076): reglas por organización y experimento, solicitudes y decisiones. */
export function getApprovals(): ApprovalService {
  if (!globalForContainer.__memtraceApprovals) {
    globalForContainer.__memtraceApprovals = new ApprovalService(getApprovalRepository(), getPrompts(), getPromptRepository(), getPromptGate(), getIdentity().identityRepository);
  }
  return globalForContainer.__memtraceApprovals;
}

/** Mapa de dependencias de un prompt e impacto antes de promover (ADR-074). */
export function getPromptMap(): PromptMapService {
  if (!globalForContainer.__memtracePromptMap) globalForContainer.__memtracePromptMap = new PromptMapService(getPrompts(), getPromptRepository(), getIdentity().identityRepository);
  return globalForContainer.__memtracePromptMap;
}

/** Playground contra el asistente real (ADR-071): el chat del agente con un override efímero de la versión a probar. */
export function getPromptPlayground(): PromptPlaygroundService {
  if (!globalForContainer.__memtracePromptPlayground) {
    globalForContainer.__memtracePromptPlayground = new PromptPlaygroundService(getPromptRepository(), getAssistantRegistry(), getChatClient());
  }
  return globalForContainer.__memtracePromptPlayground;
}

/** Registro de prompts (ADR-067). Mover un tag de entorno pasa por el gate de promoción (ADR-070). */
export function getPrompts(): PromptService {
  if (!globalForContainer.__memtracePrompts) globalForContainer.__memtracePrompts = new PromptService(getPromptRepository(), getPromptGate(), getIdentity().identityRepository, new ApprovalRuleResolver(getApprovalRepository()));
  return globalForContainer.__memtracePrompts;
}

/** Evidencia por versión de un prompt (ADR-069): trazas, feedback y scores, con los precios del catálogo. */
/** Gasto repartido por usuario, versión de prompt o entorno. */
export function getCostSplit(): CostSplitService {
  if (!globalForContainer.__memtraceCostSplit) {
    const config = configFromEnv();
    globalForContainer.__memtraceCostSplit = new CostSplitService(new ClickHouseCostSplitRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries));
  }
  return globalForContainer.__memtraceCostSplit;
}

/** Postura de seguridad de un agente (ADR-103): eventos de los detectores del SDK y runs de red team. Solo lee. */
export function getAgentSecurity(): AgentSecurityService {
  if (!globalForContainer.__memtraceAgentSecurity) {
    const config = configFromEnv();
    globalForContainer.__memtraceAgentSecurity = new AgentSecurityService(
      getIdentity().identityRepository,
      getScoreRepository(),
      new ClickHouseSecurityEventRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
    );
  }
  return globalForContainer.__memtraceAgentSecurity;
}

export function getPromptEvidence(): PromptEvidenceService {
  if (!globalForContainer.__memtracePromptEvidence) {
    globalForContainer.__memtracePromptEvidence = new PromptEvidenceService(getPromptEvidenceRepository());
  }
  return globalForContainer.__memtracePromptEvidence;
}

/** Fallos recientes de un prompt (ADR-078): errores, scores bajos, etiquetas humanas negativas y 👎 cruzados por traza. */
export function getPromptFailures(): PromptFailureService {
  if (!globalForContainer.__memtracePromptFailures) {
    const config = configFromEnv();
    globalForContainer.__memtracePromptFailures = new PromptFailureService(
      getTraceRepository(),
      getScoreRepository(),
      new ClickHouseUserFeedbackRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      getAnnotation(),
    );
  }
  return globalForContainer.__memtracePromptFailures;
}

export function getFailureFunnel(): FailureFunnelService {
  if (!globalForContainer.__memtraceFailureFunnel) {
    const config = configFromEnv();
    globalForContainer.__memtraceFailureFunnel = new FailureFunnelService(
      getTraceRepository(),
      getScoreRepository(),
      new ClickHouseUserFeedbackRepository(createEvaluationWriteClient(config), createReadOnlyClient(config), config.database, config.maxConcurrentQueries),
      getAnnotation(),
      getIdentity().identityRepository,
    );
  }
  return globalForContainer.__memtraceFailureFunnel;
}

/** Sondeo de /health para «Comprobar ahora»; mismo adapter y mismas reglas SSRF que el worker. */
export function getHealthProber(): HealthProber {
  if (!globalForContainer.__memtraceHealthProber) {
    globalForContainer.__memtraceHealthProber = new HttpHealthProber({
      timeoutMs: Number(process.env.HEALTH_PROBE_TIMEOUT_MS ?? 5000),
      allowPrivateNetworks: process.env.HEALTH_PROBE_ALLOW_PRIVATE_NETWORKS === "true",
    });
  }
  return globalForContainer.__memtraceHealthProber;
}

/** Cliente del chat de los asistentes (ADR-055); mismas reglas SSRF que el sondeo de /health. */
export function getChatClient(): ChatClient {
  if (!globalForContainer.__memtraceChatClient) {
    globalForContainer.__memtraceChatClient = new HttpChatClient({
      timeoutMs: Number(process.env.CHAT_TIMEOUT_MS ?? 60_000),
      allowPrivateNetworks: process.env.HEALTH_PROBE_ALLOW_PRIVATE_NETWORKS === "true",
    });
  }
  return globalForContainer.__memtraceChatClient;
}

/** Generación de ejemplos con el LLM de la organización (ADR-111); mismas reglas SSRF que el chat de asistentes. */
export function getDatasetGeneration(): DatasetGenerationService {
  return new DatasetGenerationService(
    getIdentity().identityRepository,
    new PostgresLlmSettingsRepository(getPostgresPool()),
    new AesSecretBox(process.env.MEMTRACE_SECRETS_KEY),
    new OpenAiCompatibleLlmClient(getChatClient()),
  );
}

/** Borradores de lecciones con el LLM de la organización (ADR-111). */
export function getLessonDrafts(): LessonDraftService {
  return new LessonDraftService(
    new PostgresLlmSettingsRepository(getPostgresPool()),
    new AesSecretBox(process.env.MEMTRACE_SECRETS_KEY),
    new OpenAiCompatibleLlmClient(getChatClient()),
  );
}
