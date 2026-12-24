import type { ReportLayout } from "@/domain/report-layout";
import type {
  AlertEventsPageDto,
  AlertRuleDto,
  AlertsOverviewDto,
  IncidentBody,
  IncidentDetailDto,
  IncidentDto,
  IncidentListDto,
  AuditPageDto,
  BudgetViewDto,
  ChartCatalogEntryDto,
  CustomMetricDefinitionDto,
  ModelMatchBody,
  ModelQualityCandidatesResponse,
  ModelQualityPendingResponse,
  ModelQualityResponse,
  ModelUsageResponse,
  NotificationsDto, PendingConnectionsResponse,
  OpenAlertsDto,
  PartnerClientDto,
  PartnerGrantDto,
  PartnershipDto,
  LevelChangePreviewDto,
  RetentionLevelDto,
  RetentionPolicyDto,
  EvaluatorTargetDto,
  ScoreConfigDto,
} from "@contract";

/** Puerto de salida: identidad y RBAC (ADR-013). Separado de TraceApi: es otro dominio, otro almacén. */

export interface LlmSettingsDto {
  configured: boolean;
  baseUrl: string | null;
  model: string | null;
  updatedAt: string | null;
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  /** cómo quiere abrir el asistente; null = lo que diga la organización */
  assistantMode?: "bubble" | "dock" | "fullscreen" | null;
}

/** Tema visual de una organización (ADR-019). `null` en un campo = usar el default de app.css. */
export interface OrganizationThemeDto {
  accentColor: string | null;
  radiusPreset: "sharp" | "soft" | "round" | null;
  /** acento cálido secundario (ADR-063) */
  secondaryColor: string | null;
  /** lista cerrada de pilas del sistema; null = Plus Jakarta Sans */
  fontPreset: "system" | "serif" | "humanist" | null;
  /** nombre visible del asistente; null = el del agente */
  assistantName: string | null;
  assistantDefaultMode: "bubble" | "dock" | "fullscreen" | null;
  /** null = todos los modos */
  assistantAllowedModes: Array<"bubble" | "dock" | "fullscreen"> | null;
  welcomeMessage: string | null;
  /** paleta cerrada de las gráficas; null = la Mediterránea */
  chartPreset: "accessible" | "sober" | null;
  /** solo lectura: lo cambian uploadAssistantAvatar / removeAssistantAvatar */
  assistantAvatarUrl: string | null;
}

/** Tema sin ningún override: todo cae en los defaults de app.css. */
export const EMPTY_THEME: OrganizationThemeDto = {
  accentColor: null,
  radiusPreset: null,
  secondaryColor: null,
  fontPreset: null,
  assistantName: null,
  assistantDefaultMode: null,
  assistantAllowedModes: null,
  welcomeMessage: null,
  chartPreset: null,
  assistantAvatarUrl: null,
};

export interface OrganizationDto {
  id: string;
  name: string;
  /** org_admin si el usuario lo es; null si solo la ve por membership directa en un experimento suyo (ADR-016). */
  myRole: "org_admin" | null;
  /** permisos que le da su rol de organización (ADR-052) */
  permissions: string[];
  theme: OrganizationThemeDto;
}

export interface ExperimentDto {
  id: string;
  organizationId: string;
  name: string;
  serviceName: string;
  /** etiqueta del rol; para decidir qué mostrar, usar `permissions` */
  myRole: string;
  /** permisos efectivos en este experimento: rol de organización + rol de experimento (ADR-052) */
  permissions: string[];
  /** Tema de la organización dueña, embebido para que MainLayout lo aplique sin otra llamada. */
  organizationTheme: OrganizationThemeDto;
}

export interface ApiKeyDto {
  id: string;
  experimentId: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** Token de acceso personal (ADR-110): lo usa la herramienta de la persona (p. ej. su Claude Code) para leer MemTrace vía MCP. */
export interface AccessTokenDto {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

export interface MemberDto {
  userId: string;
  email: string;
  name: string | null;
  role: string;
  image?: string | null;
  /** `manual`, o el proveedor de identidad que gestiona esta membresía (ADR-052) */
  source: "manual" | "oidc" | "scim";
}

export interface PendingInvitationDto {
  id: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface MembersResponseDto {
  members: MemberDto[];
  pendingInvitations: PendingInvitationDto[];
}

export interface NewScoreConfigInput {
  name: string;
  dataType: ScoreConfigDto["dataType"];
  minValue?: number | null;
  maxValue?: number | null;
  categories?: Array<{ label: string; value: number | null }> | null;
  description?: string | null;
}

export interface ScoreConfigPatchInput {
  description?: string | null;
  minValue?: number;
  maxValue?: number;
  categories?: Array<{ label: string; value: number | null }>;
}

/** Gráfico custom guardado por el usuario (ADR-027); su definición usa la misma forma que el query de ClickHouse. */
/** Lo que se envía al crear o cambiar una regla de alerta (ADR-086). */
export type AlertRuleBody = Pick<AlertRuleDto, "name" | "metric" | "customMetricId" | "comparator" | "threshold" | "windowMinutes" | "minSamples" | "reminderMinutes" | "recipients" | "enabled"> & { params?: AlertRuleDto["params"] };

export interface BudgetBody {
  monthlyUsd: number;
  warnPercent: number;
  recipients: string[];
  enabled: boolean;
}

export interface SavedCustomMetricDto {
  id: string;
  name: string;
  definition: CustomMetricDefinitionDto;
  createdAt: string;
}

/** Gráfico guardado que referencian los bloques de un informe. */
export interface MetricReportChartDto {
  customMetricId: string;
  name: string;
  definition: CustomMetricDefinitionDto;
}

export interface MetricReportSummaryDto {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface MetricReportDto extends MetricReportSummaryDto {
  /** Pestañas → secciones → bloques (ADR-107). */
  layout: ReportLayout;
  charts: MetricReportChartDto[];
}

/** Un grupo del proveedor de identidad que da un rol; sin `experimentId` el rol es de toda la organización (ADR-052). */
export interface ExternalMappingDto {
  id: string;
  externalGroup: string;
  experimentId: string | null;
  role: string;
  createdAt: string;
}

export interface ScimTokenDto {
  id: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface OrganizationIdentityDto {
  groupsClaim: string;
  mappings: ExternalMappingDto[];
  scimTokens: ScimTokenDto[];
  scimBaseUrl: string;
}

export interface IdentityApi {
  /** Sube la foto propia; devuelve la URL con la que se muestra. */
  uploadAvatar(image: Blob, signal?: AbortSignal): Promise<{ image: string }>;
  /** Quita la foto subida (vuelve la de Google/Microsoft, si hay). */
  removeAvatar(signal?: AbortSignal): Promise<void>;
  setAssistantMode(assistantMode: CurrentUser["assistantMode"], signal?: AbortSignal): Promise<void>;
  uploadAssistantAvatar(organizationId: string, image: Blob, signal?: AbortSignal): Promise<{ image: string }>;
  removeAssistantAvatar(organizationId: string, signal?: AbortSignal): Promise<void>;
  /** `null` si no hay sesión (401) — nunca lanza para ese caso, es la forma normal de comprobar el login. */
  getMe(signal?: AbortSignal): Promise<CurrentUser | null>;
  listOrganizations(signal?: AbortSignal): Promise<OrganizationDto[]>;
  createOrganization(name: string, signal?: AbortSignal): Promise<OrganizationDto>;
  addOrgAdmin(organizationId: string, email: string, signal?: AbortSignal): Promise<void>;
  listOrgMembers(organizationId: string, signal?: AbortSignal): Promise<MembersResponseDto>;
  /** Modelo de IA de la organización (ADR-111). La clave solo viaja de ida. */
  getLlmSettings(organizationId: string, signal?: AbortSignal): Promise<LlmSettingsDto>;
  saveLlmSettings(organizationId: string, body: { baseUrl: string; model: string; apiKey?: string }, signal?: AbortSignal): Promise<LlmSettingsDto>;
  deleteLlmSettings(organizationId: string, signal?: AbortSignal): Promise<void>;
  updateOrganizationTheme(organizationId: string, theme: OrganizationThemeDto, signal?: AbortSignal): Promise<OrganizationDto>;
  /** Retención de trazas por nivel de riesgo (ADR-102): el plazo de cada nivel y el de cada agente. Exige `retention:manage` o `governance:read`. */
  getRiskPolicy(organizationId: string, signal?: AbortSignal): Promise<RetentionPolicyDto>;
  /** Qué agentes y cuántos spans perderían datos al dejar el nivel en `days`. No cambia nada. */
  previewLevelRetention(organizationId: string, level: RetentionLevelDto, days: number, signal?: AbortSignal): Promise<LevelChangePreviewDto>;
  /** Fija el plazo de un nivel. Bajarlo con agentes en él exige `confirmLowering`. `high` y `unclassified` no bajan de 180 días. */
  setLevelRetention(organizationId: string, level: RetentionLevelDto, days: number, confirmLowering: boolean, signal?: AbortSignal): Promise<RetentionPolicyDto>;
  /** Registro de auditoría de la organización, de más reciente a más antiguo (ADR-084). Exige `audit:read`. */
  listAuditLog(organizationId: string, filter: { action?: string; experimentId?: string; from?: string; to?: string; cursor?: string; limit?: number }, signal?: AbortSignal): Promise<AuditPageDto>;
  /** Cuántas entradas tendría la descarga del registro, sin descargar ni registrar nada (ADR-084). Lanza si el rango no vale. */
  previewAuditExport(organizationId: string, range: { from: string; to: string }, signal?: AbortSignal): Promise<{ rows: number; maxRows: number }>;
  /** Dirección de descarga del registro en JSON Lines. Exige `audit:read`. */
  auditExportUrl(organizationId: string, range: { from: string; to: string }): string;
  /** Dirección del comprobante de una descarga terminada (nº de registros y SHA-256). */
  exportManifestUrl(organizationId: string, exportId: string): string;
  /** Consultoras con acceso a la organización y las personas concretas con su rol (ADR-091). Solo org_admin. */
  listPartnerships(organizationId: string, signal?: AbortSignal): Promise<PartnershipDto[]>;
  /** La consultora se identifica por el id de SU organización, que ella facilita. Por sí sola no da acceso a nada. */
  createPartnership(organizationId: string, partnerOrganizationId: string, signal?: AbortSignal): Promise<PartnershipDto>;
  revokePartnership(organizationId: string, partnershipId: string, signal?: AbortSignal): Promise<void>;
  /** `experimentId: null` = todos los experimentos de la organización. Repetir persona y alcance cambia el rol. */
  grantPartnerAccess(organizationId: string, partnershipId: string, input: { email: string; role: string; experimentId: string | null }, signal?: AbortSignal): Promise<PartnerGrantDto>;
  revokePartnerGrant(organizationId: string, partnershipId: string, grantId: string, signal?: AbortSignal): Promise<void>;
  /** Para las personas de una consultora: los clientes que les dieron acceso. */
  listPartnerClients(signal?: AbortSignal): Promise<PartnerClientDto[]>;
  /** Valida una exportación y dice cuántas filas tendría, sin descargar ni registrar nada. Lanza si el rango o el tamaño no valen. */
  previewExport(experimentId: string, request: { kind: string; from: string; to: string }, signal?: AbortSignal): Promise<{ rows: number; maxRows: number }>;
  /** Dirección de descarga de una exportación en JSON Lines (ADR-084). Exige `data:export`; el navegador la descarga con su sesión. */
  exportUrl(experimentId: string, request: { kind: string; from: string; to: string }): string;
  /** Identidad externa de la organización: claim de grupos, mapeos y tokens SCIM. Solo org_admin. */
  getOrganizationIdentity(organizationId: string, signal?: AbortSignal): Promise<OrganizationIdentityDto>;
  setGroupsClaim(organizationId: string, groupsClaim: string, signal?: AbortSignal): Promise<void>;
  createExternalMapping(organizationId: string, input: { externalGroup: string; experimentId: string | null; role: string }, signal?: AbortSignal): Promise<ExternalMappingDto>;
  deleteExternalMapping(organizationId: string, mappingId: string, signal?: AbortSignal): Promise<void>;
  /** El campo `plaintext` solo viene relleno aquí. */
  createScimToken(organizationId: string, signal?: AbortSignal): Promise<ScimTokenDto & { plaintext: string }>;
  revokeScimToken(organizationId: string, tokenId: string, signal?: AbortSignal): Promise<void>;
  listExperiments(signal?: AbortSignal): Promise<ExperimentDto[]>;
  /** Crea un experimento, que es un agente (ADR-054): `profile` es su ficha en el catálogo de asistentes. */
  createExperiment(organizationId: string, name: string, serviceName: string, profile?: { description?: string }, signal?: AbortSignal): Promise<ExperimentDto>;
  addExperimentMember(experimentId: string, email: string, role: string, signal?: AbortSignal): Promise<void>;
  listExperimentMembers(experimentId: string, signal?: AbortSignal): Promise<MembersResponseDto>;
  listApiKeys(experimentId: string, signal?: AbortSignal): Promise<ApiKeyDto[]>;
  /** El campo `plaintext` solo viene relleno aquí — no se puede volver a consultar después. */
  createApiKey(experimentId: string, signal?: AbortSignal): Promise<ApiKeyDto & { plaintext: string }>;
  revokeApiKey(experimentId: string, keyId: string, signal?: AbortSignal): Promise<void>;

  /** Tokens de acceso personales (ADR-110) de quien está conectado: cada persona gestiona solo los suyos. */
  listAccessTokens(signal?: AbortSignal): Promise<AccessTokenDto[]>;
  /** El campo `plaintext` solo viene relleno aquí — no se puede volver a consultar después. */
  createAccessToken(name: string, expiresInDays: number, signal?: AbortSignal): Promise<AccessTokenDto & { plaintext: string }>;
  revokeAccessToken(tokenId: string, signal?: AbortSignal): Promise<void>;

  /** Alertas del agente con su estado, historial reciente y presupuesto (ADR-086). Basta `experiment:read`. */
  getAlerts(experimentId: string, signal?: AbortSignal): Promise<AlertsOverviewDto>;
  /** Cambiar reglas y presupuesto exige `alert:manage`. El cuerpo es el mismo al crear y al cambiar: la API dice qué campo falla. */
  createAlertRule(experimentId: string, rule: AlertRuleBody, signal?: AbortSignal): Promise<AlertRuleDto>;
  updateAlertRule(experimentId: string, ruleId: string, rule: AlertRuleBody, signal?: AbortSignal): Promise<AlertRuleDto>;
  deleteAlertRule(experimentId: string, ruleId: string, signal?: AbortSignal): Promise<void>;
  /** Incidentes graves de la organización que la persona puede ver (ADR-112). */
  listIncidents(organizationId: string, signal?: AbortSignal): Promise<IncidentListDto>;
  getIncident(organizationId: string, incidentId: string, signal?: AbortSignal): Promise<IncidentDetailDto>;
  createIncident(organizationId: string, body: IncidentBody, signal?: AbortSignal): Promise<IncidentDto>;
  updateIncident(organizationId: string, incidentId: string, body: IncidentBody, signal?: AbortSignal): Promise<IncidentDto>;
  getIncidentRecipients(organizationId: string, signal?: AbortSignal): Promise<{ emails: string[] }>;
  setIncidentRecipients(organizationId: string, emails: string[], signal?: AbortSignal): Promise<{ emails: string[] }>;
  listAlertEvents(experimentId: string, cursor?: string, signal?: AbortSignal): Promise<AlertEventsPageDto>;
  setBudget(experimentId: string, budget: BudgetBody, signal?: AbortSignal): Promise<BudgetViewDto>;
  deleteBudget(experimentId: string, signal?: AbortSignal): Promise<void>;
  /** Alertas disparadas ahora en los agentes que la persona puede leer, para la campana de la barra superior. */
  listOpenAlerts(signal?: AbortSignal): Promise<OpenAlertsDto>;
  /** Avisos recientes de la campana (alertas disparadas o resueltas y presupuestos), con cuántos no ha leído esta persona (ADR-094). */
  listNotifications(signal?: AbortSignal): Promise<NotificationsDto>;
  /** Conexiones usadas y sin aprobar de los agentes que se pueden leer (ADR-053). */
  listPendingConnections(signal?: AbortSignal): Promise<PendingConnectionsResponse>;
  /** «Marcar todo como leído»: lo que haya ahora deja de contar como nuevo. */
  markNotificationsRead(signal?: AbortSignal): Promise<void>;

  /** Calidad (Arena) de cada modelo del catálogo de precios para este agente, con los candidatos pendientes y cuáles usa el agente (ADR-025). Basta `experiment:read`. */
  getModelUsage(experimentId: string, signal?: AbortSignal): Promise<ModelUsageResponse>;
  getModelQuality(experimentId: string, signal?: AbortSignal): Promise<ModelQualityResponse>;
  /** Los modelos con candidatos sin decidir y todos sus candidatos. Exige `pricing:manage`. */
  listModelQualityCandidates(experimentId: string, scope: "in_use" | "all", signal?: AbortSignal): Promise<ModelQualityCandidatesResponse>;
  /** Confirma, descarta o declara sin equivalente. Vale para toda la organización y queda en la auditoría. Exige `pricing:manage`. */
  decideModelMatch(experimentId: string, modelKey: string, body: ModelMatchBody, signal?: AbortSignal): Promise<void>;
  /** Quita las decisiones de un modelo: vuelve a lo automático. Exige `pricing:manage`. */
  clearModelMatch(experimentId: string, modelKey: string, signal?: AbortSignal): Promise<void>;
  /** Modelos en uso que esperan una decisión, para la pestaña «Models» de la campana (estado vivo, ADR-094). */
  getModelQualityPending(signal?: AbortSignal): Promise<ModelQualityPendingResponse>;

  /** Gráficos custom guardados del experimento (ADR-027), más recientes primero. */
  listCustomMetrics(experimentId: string, signal?: AbortSignal): Promise<SavedCustomMetricDto[]>;
  createCustomMetric(experimentId: string, name: string, definition: CustomMetricDefinitionDto, signal?: AbortSignal): Promise<SavedCustomMetricDto>;
  deleteCustomMetric(experimentId: string, metricId: string, signal?: AbortSignal): Promise<void>;

  /** Catálogo de datos de las Custom charts (ADR-078): los nombres de negocio y la visibilidad de pasos y atributos. Solo las ediciones. */
  listChartCatalog(experimentId: string, signal?: AbortSignal): Promise<ChartCatalogEntryDto[]>;
  /** Pone nombre o visibilidad a un paso o atributo. Sin nombre y en automático vuelve al valor por defecto y devuelve null. Exige `catalog:manage`. */
  saveChartCatalogEntry(
    experimentId: string,
    entry: { kind: "step" | "attribute"; key: string; displayName: string | null; visibility?: "auto" | "shown" | "hidden" },
    signal?: AbortSignal,
  ): Promise<ChartCatalogEntryDto | null>;
  /** Vuelve a automático el nombre y la visibilidad. */
  deleteChartCatalogEntry(experimentId: string, kind: "step" | "attribute", key: string, signal?: AbortSignal): Promise<void>;

  /** Score configs (ADR-036): rúbricas de anotación. Crear/editar/archivar exige admin del experimento. */
  listScoreConfigs(experimentId: string, includeArchived?: boolean, signal?: AbortSignal): Promise<ScoreConfigDto[]>;
  createScoreConfig(experimentId: string, input: NewScoreConfigInput, signal?: AbortSignal): Promise<ScoreConfigDto>;
  updateScoreConfig(experimentId: string, configId: string, patch: ScoreConfigPatchInput, signal?: AbortSignal): Promise<ScoreConfigDto>;
  archiveScoreConfig(experimentId: string, configId: string, signal?: AbortSignal): Promise<ScoreConfigDto>;
  /** Objetivos de pass rate propios de los evaluadores (ADR-108). Sin objetivo, el evaluador usa el 80 % por defecto. */
  listEvaluatorTargets(experimentId: string, signal?: AbortSignal): Promise<EvaluatorTargetDto[]>;
  setEvaluatorTarget(experimentId: string, evaluatorName: string, targetPassRate: number, signal?: AbortSignal): Promise<EvaluatorTargetDto>;
  removeEvaluatorTarget(experimentId: string, evaluatorName: string, signal?: AbortSignal): Promise<void>;
  unarchiveScoreConfig(experimentId: string, configId: string, signal?: AbortSignal): Promise<ScoreConfigDto>;

  /** Informes guardados del experimento (ADR-035): agrupan varios gráficos ya guardados en un grid. */
  listMetricReports(experimentId: string, signal?: AbortSignal): Promise<MetricReportSummaryDto[]>;
  createMetricReport(experimentId: string, name: string, signal?: AbortSignal): Promise<MetricReportSummaryDto>;
  getMetricReport(experimentId: string, reportId: string, signal?: AbortSignal): Promise<MetricReportDto>;
  renameMetricReport(experimentId: string, reportId: string, name: string, signal?: AbortSignal): Promise<MetricReportDto>;
  deleteMetricReport(experimentId: string, reportId: string, signal?: AbortSignal): Promise<void>;
  setMetricReportLayout(experimentId: string, reportId: string, layout: ReportLayout, signal?: AbortSignal): Promise<MetricReportDto>;
  sendMetricReportEmail(experimentId: string, reportId: string, toEmails: string[], range: { from: string; to: string }, signal?: AbortSignal): Promise<void>;
}
