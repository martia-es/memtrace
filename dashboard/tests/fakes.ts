import type { LessonApi, NewLessonInput } from "@/application/lesson-api";
import type { IncidentBody, IncidentDetailDto, IncidentDto, IncidentListDto } from "@contract";
import type { SandboxListParams } from "@/application/trace-api";
import type { SandboxDetailResponse, SandboxListResponse } from "@contract";
import type { ReportLayout } from "@/domain/report-layout";
import { permissionsOf } from "./permissions";
import type { AgentSecurityDto, AlertEventsPageDto, AlertRuleDto, AlertsOverviewDto, MonthCostDto, AuditPageDto, BudgetViewDto, ChartCatalogEntryDto, ModelMatchBody, ModelQualityCandidatesResponse, ModelQualityPendingResponse, ModelQualityResponse, ModelUsageResponse, NotificationsDto, PendingConnectionsResponse, OpenAlertsDto, PartnerClientDto, PartnerGrantDto, PartnershipDto, LevelChangePreviewDto, RetentionLevelDto, RetentionPolicyDto } from "@contract";
import type {
  AddQueueItemsResponse,
  CostSplitResponse,
  InterAnnotatorAgreementResponse,
  JudgeHumanAgreementResponse,
  AnnotationQueueDetailResponse,
  AnnotationQueueDto,
  AnnotationQueueListItemDto,
  AnnotationQueueSummaryDto,
  AnnotationQueuesListResponse,
  ReviewerCandidatesResponse,
  LowRatedResponse,
  ErrorOverviewResponse,
  FeedbackOverviewResponse,
  FeedbackRatingsResponse,
  TraceFeedbackResponse,
  AnnotationRatingsResponse,
  NextQueueItemResponse,
  QueueItemDto,
  QueueItemsResponse,
  QueueResolutionDto,
  QueueResultItemDto,
  QueueResultsResponse,
  TraceQueuesResponse,
  ResolveQueueItemBody,
  AttributeKeysResponse,
  AttributeValuesResponse,
  ConversationDetailResponse,
  ConversationListResponse,
  ConversationSummaryDto,
  ConversationTreeResponse,
  CustomMetricDefinitionDto,
  EvaluatorTargetDto,
  ScoreConfigDto,
  TraceAnnotationsResponse,
  CustomMetricResultResponse,
  DatasetDto,
  DatasetFolderDto,
  DatasetFoldersListResponse,
  DatasetCategoryDto,
  CommitDatasetChangesBody,
  PromoteTracesBody,
  PromoteTracesResponse,
  DatasetItemDto,
  DatasetItemsListResponse,
  DatasetRunDetailResponse,
  DatasetRunItemResultDto,
  DatasetRunSummaryDto,
  DatasetRunsListResponse,
  DatasetsListResponse,
  DatasetVersionDiffResponse,
  DatasetVersionDto,
  DatasetVersionsListResponse,
  RunListItemDto,
  RunNoiseComparisonResponse,
  RunsListResponse,
  RunVariabilityResponse,
  ScoreAggregateDto,
  ExperimentUsageResponse,
  ModelPricingResponse,
  OverviewResponse,
  MemPatternsResponse, MemReadinessResponse,
  LessonDetailDto,
  LessonEffectDto,
  LessonSummaryDto, LessonTestCaseDto, LessonTestResponse,
  LessonContentDto,
  LessonStatusDto,
  RevisionsResponse,
  ServicesResponse,
  SpanListResponse,
  SpanNodeDto,
  SpanRowDto,
  StepKindsResponse,
  TraceDetailResponse,
  TraceListResponse,
  TraceSummaryDto,
  TranscriptResponse,
} from "@contract";
import type { CostSplitGroup, ListConversationsParams, ListSpansParams, ListTracesParams, RangeParams, SaveAnnotationBody, TraceApi, AddQueueItemsBody, AnnotationQueuePatchBody, NewAnnotationQueueBody, QueueLabelBody, AgreementScope } from "@/application/trace-api";
import {
  type AlertRuleBody,
  type BudgetBody,
  EMPTY_THEME,
  type AccessTokenDto,
  type ApiKeyDto,
  type CurrentUser,
  type ExperimentDto,
  type ExternalMappingDto,
  type IdentityApi,
  type MembersResponseDto,
  type MetricReportDto,
  type NewScoreConfigInput,
  type ScoreConfigPatchInput,
  type MetricReportSummaryDto,
  type OrganizationDto,
  type OrganizationIdentityDto,
  type ScimTokenDto,
  type OrganizationThemeDto,
  type SavedCustomMetricDto,
} from "@/application/identity-api";

const NO_THEME: OrganizationThemeDto = EMPTY_THEME;

/** Puerto de identidad (ADR-013): usada solo por OnboardingGuide en estas pruebas de UI, sin sesión real. */
/** Política de riesgo de ejemplo (ADR-102): un agente en cada nivel, con el plazo de su nivel. */
export function riskPolicy(over: Partial<RetentionPolicyDto> = {}): RetentionPolicyDto {
  return {
    organizationId: "org-1", minDays: 1, maxDays: 365, aiActFloorDays: 180,
    levels: [
      { level: "high", days: 365, minDays: 180, agents: 1 },
      { level: "limited", days: 90, minDays: 1, agents: 0 },
      { level: "minimal", days: 30, minDays: 1, agents: 1 },
      { level: "unclassified", days: 180, minDays: 180, agents: 1 },
    ],
    agents: [
      { experimentId: "exp-1", name: "claims-assistant", serviceName: "claims", level: "high", effectiveDays: 365, intendedPurpose: "Classifies motor-insurance claims by type and urgency.", classifiedBy: { id: "u1", name: "Marta F.", email: "m@acme.test" }, classifiedAt: "2026-10-19T10:00:00.000Z" },
      { experimentId: "exp-2", name: "weather-assistant", serviceName: "weather", level: "minimal", effectiveDays: 30, intendedPurpose: "", classifiedBy: null, classifiedAt: null },
      { experimentId: "exp-3", name: "rag-assistant", serviceName: "rag", level: null, effectiveDays: 180, intendedPurpose: "", classifiedBy: null, classifiedAt: null },
    ],
    ...over,
  };
}

export class FakeIdentityApi implements IdentityApi {
  async getMe(): Promise<CurrentUser | null> {
    return null;
  }
  async listOrganizations(): Promise<OrganizationDto[]> {
    return [];
  }
  async createOrganization(name: string): Promise<OrganizationDto> {
    return { id: "org-1", name, myRole: "org_admin", permissions: permissionsOf("org_admin"), theme: NO_THEME };
  }
  async addOrgAdmin(): Promise<void> {}
  async uploadAvatar(): Promise<{ image: string }> {
    return { image: "/api/v1/users/u1/avatar?v=1" };
  }

  async removeAvatar(): Promise<void> {}
  async setAssistantMode(): Promise<void> {}
  async uploadAssistantAvatar(organizationId: string): Promise<{ image: string }> {
    return { image: `/api/v1/organizations/${organizationId}/assistant-avatar?v=1` };
  }
  async removeAssistantAvatar(): Promise<void> {}

  async listOrgMembers(): Promise<MembersResponseDto> {
    return { members: [], pendingInvitations: [] };
  }
  async getLlmSettings() {
    return { configured: false, baseUrl: null, model: null, updatedAt: null };
  }
  async saveLlmSettings(_organizationId: string, body: { baseUrl: string; model: string }) {
    return { configured: true, baseUrl: body.baseUrl, model: body.model, updatedAt: "2026-12-24T00:00:00Z" };
  }
  async deleteLlmSettings() {}

  async updateOrganizationTheme(organizationId: string, theme: OrganizationThemeDto): Promise<OrganizationDto> {
    return { id: organizationId, name: "org", myRole: "org_admin", permissions: permissionsOf("org_admin"), theme };
  }
  alerts: AlertsOverviewDto = { rules: [], events: [], budget: null, monthCost: NO_MONTH_COST };
  alertCalls: Array<{ op: string; id?: string; body?: unknown }> = [];
  /** si se pone, crear o cambiar una regla / el presupuesto falla con este error (p. ej. un 400 con campos) */
  alertError: Error | null = null;
  openAlerts: OpenAlertsDto = { items: [] };
  olderEvents: AlertEventsPageDto = { items: [], nextCursor: null };
  async getAlerts(): Promise<AlertsOverviewDto> {
    return this.alerts;
  }
  async createAlertRule(_experimentId: string, body: AlertRuleBody): Promise<AlertRuleDto> {
    this.alertCalls.push({ op: "create", body });
    if (this.alertError) throw this.alertError;
    const rule: AlertRuleDto = { ...body, params: body.params ?? {}, id: `rule-${this.alerts.rules.length + 1}`, experimentId: "exp-1", createdAt: "2026-10-10T00:00:00.000Z", updatedAt: "2026-10-10T00:00:00.000Z" };
    this.alerts = { ...this.alerts, rules: [...this.alerts.rules, { rule, status: null }], monthCost: NO_MONTH_COST };
    return rule;
  }
  async updateAlertRule(_experimentId: string, ruleId: string, body: AlertRuleBody): Promise<AlertRuleDto> {
    this.alertCalls.push({ op: "update", id: ruleId, body });
    if (this.alertError) throw this.alertError;
    const current = this.alerts.rules.find((r) => r.rule.id === ruleId)!.rule;
    const rule = { ...current, ...body };
    this.alerts = { ...this.alerts, rules: this.alerts.rules.map((r) => (r.rule.id === ruleId ? { rule, status: null } : r)), monthCost: NO_MONTH_COST };
    return rule;
  }
  async deleteAlertRule(_experimentId: string, ruleId: string): Promise<void> {
    this.alertCalls.push({ op: "delete", id: ruleId });
    this.alerts = { ...this.alerts, rules: this.alerts.rules.filter((r) => r.rule.id !== ruleId), monthCost: NO_MONTH_COST };
  }
  async listAlertEvents(_experimentId: string, cursor?: string): Promise<AlertEventsPageDto> {
    this.alertCalls.push({ op: "events", id: cursor });
    return this.olderEvents;
  }
  async setBudget(_experimentId: string, body: BudgetBody): Promise<BudgetViewDto> {
    this.alertCalls.push({ op: "setBudget", body });
    if (this.alertError) throw this.alertError;
    const view: BudgetViewDto = { budget: { experimentId: "exp-1", ...body, updatedAt: "2026-10-10T00:00:00.000Z" }, month: "2026-10-01", spentUsd: 0, percent: 0, projectedUsd: null };
    this.alerts = { ...this.alerts, budget: view, monthCost: NO_MONTH_COST };
    return view;
  }
  async deleteBudget(): Promise<void> {
    this.alertCalls.push({ op: "deleteBudget" });
    this.alerts = { ...this.alerts, budget: null, monthCost: NO_MONTH_COST };
  }
  incidents: IncidentListDto = { items: [], agents: [] };
  incidentEvents: IncidentDetailDto["events"] = [];
  incidentCalls: Array<{ op: string; id?: string; body?: unknown }> = [];
  async listIncidents(): Promise<IncidentListDto> {
    return this.incidents;
  }
  async getIncident(_org: string, id: string): Promise<IncidentDetailDto> {
    return { incident: this.incidents.items.find((i) => i.id === id)!, events: this.incidentEvents };
  }
  async createIncident(_org: string, body: IncidentBody): Promise<IncidentDto> {
    this.incidentCalls.push({ op: "create", body });
    return { id: "new" } as IncidentDto;
  }
  async updateIncident(_org: string, id: string, body: IncidentBody): Promise<IncidentDto> {
    this.incidentCalls.push({ op: "update", id, body });
    return { id } as IncidentDto;
  }
  async getIncidentRecipients() {
    return { emails: [] as string[] };
  }
  async setIncidentRecipients(_org: string, emails: string[]) {
    this.incidentCalls.push({ op: "recipients", body: emails });
    return { emails };
  }
  async listOpenAlerts(): Promise<OpenAlertsDto> {
    return this.openAlerts;
  }
  notifications: NotificationsDto = { items: [], unread: 0 };
  notificationCalls: string[] = [];
  async listNotifications(): Promise<NotificationsDto> {
    return this.notifications;
  }
  pendingConnections: PendingConnectionsResponse = { items: [] };
  async listPendingConnections(): Promise<PendingConnectionsResponse> {
    return this.pendingConnections;
  }
  async markNotificationsRead(): Promise<void> {
    this.notificationCalls.push("read");
    this.notifications = { items: this.notifications.items.map((n) => ({ ...n, read: true })), unread: 0 };
    this.openAlerts = { items: this.openAlerts.items.map((a) => ({ ...a, read: true })) };
    this.pendingConnections = { items: this.pendingConnections.items.map((c) => ({ ...c, read: true })) };
  }
  modelQuality: ModelQualityResponse = { source: { name: "Arena", board: "text", category: "overall", license: "CC BY 4.0", url: "https://arena.ai", publishedAt: null, syncedAt: null }, items: [], counts: { needsReview: 0, pending: 0, inUse: 0 } };
  modelQualityCandidates: ModelQualityCandidatesResponse = { items: [] };
  modelQualityPending: ModelQualityPendingResponse = { total: 0, items: [] };
  modelQualityCalls: Array<{ op: string; experimentId?: string; modelKey?: string; scope?: string; body?: ModelMatchBody }> = [];
  modelQualityError: Error | null = null;
  modelUsage: ModelUsageResponse = { models: [], totals: { costUsd: 0, savingUsd: 0, withoutScore: 0 } };
  async getModelUsage(): Promise<ModelUsageResponse> {
    return this.modelUsage;
  }
  async getModelQuality(experimentId: string): Promise<ModelQualityResponse> {
    this.modelQualityCalls.push({ op: "overview", experimentId });
    if (this.modelQualityError) throw this.modelQualityError;
    return this.modelQuality;
  }
  async listModelQualityCandidates(experimentId: string, scope: "in_use" | "all"): Promise<ModelQualityCandidatesResponse> {
    this.modelQualityCalls.push({ op: "candidates", experimentId, scope });
    return this.modelQualityCandidates;
  }
  async decideModelMatch(experimentId: string, modelKey: string, body: ModelMatchBody): Promise<void> {
    this.modelQualityCalls.push({ op: "decide", experimentId, modelKey, body });
    if (this.modelQualityError) throw this.modelQualityError;
  }
  async clearModelMatch(experimentId: string, modelKey: string): Promise<void> {
    this.modelQualityCalls.push({ op: "clear", experimentId, modelKey });
  }
  async getModelQualityPending(): Promise<ModelQualityPendingResponse> {
    return this.modelQualityPending;
  }
  retention: RetentionPolicyDto = riskPolicy();
  retentionCalls: Array<{ level: string; days: number; confirmLowering: boolean }> = [];
  /** lo que contestaría la vista previa de un cambio de plazo */
  previewAgents = 0;
  previewSpans: number | null = 0;
  async getRiskPolicy(): Promise<RetentionPolicyDto> {
    return this.retention;
  }
  async previewLevelRetention(_organizationId: string, level: RetentionLevelDto, days: number): Promise<LevelChangePreviewDto> {
    const previousDays = this.retention.levels.find((l) => l.level === level)!.days;
    const lowering = days < previousDays;
    return { level, previousDays, days, lowering, agents: lowering ? this.previewAgents : 0, spans: lowering ? this.previewSpans : 0 };
  }
  async setLevelRetention(_organizationId: string, level: RetentionLevelDto, days: number, confirmLowering: boolean): Promise<RetentionPolicyDto> {
    this.retentionCalls.push({ level, days, confirmLowering });
    this.retention = { ...this.retention, levels: this.retention.levels.map((l) => (l.level === level ? { ...l, days } : l)) };
    return this.retention;
  }
  auditPage: AuditPageDto = { items: [], nextCursor: null };
  auditRequests: Array<Record<string, unknown>> = [];
  async listAuditLog(_organizationId: string, filter: Record<string, unknown>): Promise<AuditPageDto> {
    this.auditRequests.push(filter);
    return this.auditPage;
  }
  partnerships: PartnershipDto[] = [];
  partnerClients: PartnerClientDto[] = [];
  partnerCalls: Array<{ call: string; args: unknown[] }> = [];
  async listPartnerships(): Promise<PartnershipDto[]> {
    return this.partnerships;
  }
  async createPartnership(_org: string, partnerOrganizationId: string): Promise<PartnershipDto> {
    this.partnerCalls.push({ call: "createPartnership", args: [partnerOrganizationId] });
    const created = { id: "p-new", partnerOrganizationId, partnerOrganizationName: "New partner", createdAt: "2026-10-10T00:00:00Z", grants: [] };
    this.partnerships = [...this.partnerships, created];
    return created;
  }
  async revokePartnership(_org: string, partnershipId: string): Promise<void> {
    this.partnerCalls.push({ call: "revokePartnership", args: [partnershipId] });
    this.partnerships = this.partnerships.filter((p) => p.id !== partnershipId);
  }
  async grantPartnerAccess(_org: string, partnershipId: string, input: { email: string; role: string; experimentId: string | null }): Promise<PartnerGrantDto> {
    this.partnerCalls.push({ call: "grantPartnerAccess", args: [partnershipId, input] });
    const grant = { id: "g-new", partnershipId, userId: "u-x", userEmail: input.email, userName: null, role: input.role, experimentId: input.experimentId, createdAt: "2026-10-10T00:00:00Z" };
    this.partnerships = this.partnerships.map((p) => (p.id === partnershipId ? { ...p, grants: [...p.grants, grant] } : p));
    return grant;
  }
  async revokePartnerGrant(_org: string, partnershipId: string, grantId: string): Promise<void> {
    this.partnerCalls.push({ call: "revokePartnerGrant", args: [partnershipId, grantId] });
    this.partnerships = this.partnerships.map((p) => (p.id === partnershipId ? { ...p, grants: p.grants.filter((g) => g.id !== grantId) } : p));
  }
  async listPartnerClients(): Promise<PartnerClientDto[]> {
    return this.partnerClients;
  }
  exportPreview: { rows: number; maxRows: number } | Error = { rows: 12, maxRows: 2_000_000 };
  async previewAuditExport(): Promise<{ rows: number; maxRows: number }> {
    return { rows: 3, maxRows: 2_000_000 };
  }
  auditExportUrl(organizationId: string, range: { from: string; to: string }): string {
    return `/api/v1/organizations/${organizationId}/audit/export?${new URLSearchParams(range).toString()}`;
  }
  exportManifestUrl(organizationId: string, exportId: string): string {
    return `/api/v1/organizations/${organizationId}/audit/export/${exportId}/manifest`;
  }
  async previewExport(): Promise<{ rows: number; maxRows: number }> {
    if (this.exportPreview instanceof Error) throw this.exportPreview;
    return this.exportPreview;
  }
  exportUrl(experimentId: string, request: { kind: string; from: string; to: string }): string {
    return `/api/v1/experiments/${experimentId}/export?kind=${request.kind}&from=${request.from}&to=${request.to}`;
  }
  identity: OrganizationIdentityDto = { groupsClaim: "groups", mappings: [], scimTokens: [], scimBaseUrl: "https://mt.test/api/scim/v2" };
  async getOrganizationIdentity(): Promise<OrganizationIdentityDto> {
    return this.identity;
  }
  async setGroupsClaim(_organizationId: string, groupsClaim: string): Promise<void> {
    this.identity = { ...this.identity, groupsClaim };
  }
  async createExternalMapping(_organizationId: string, input: { externalGroup: string; experimentId: string | null; role: string }): Promise<ExternalMappingDto> {
    const mapping = { id: `m${this.identity.mappings.length + 1}`, createdAt: "2026-10-05T00:00:00.000Z", ...input };
    this.identity = { ...this.identity, mappings: [...this.identity.mappings, mapping] };
    return mapping;
  }
  async deleteExternalMapping(_organizationId: string, mappingId: string): Promise<void> {
    this.identity = { ...this.identity, mappings: this.identity.mappings.filter((m) => m.id !== mappingId) };
  }
  async createScimToken(): Promise<ScimTokenDto & { plaintext: string }> {
    const token = { id: `t${this.identity.scimTokens.length + 1}`, tokenPrefix: "mtscim_abcde", createdAt: "2026-10-05T00:00:00.000Z", lastUsedAt: null };
    this.identity = { ...this.identity, scimTokens: [...this.identity.scimTokens, token] };
    return { ...token, plaintext: "mtscim_abcde-secret" };
  }
  async revokeScimToken(_organizationId: string, tokenId: string): Promise<void> {
    this.identity = { ...this.identity, scimTokens: this.identity.scimTokens.filter((t) => t.id !== tokenId) };
  }
  async listExperiments(): Promise<ExperimentDto[]> {
    return [];
  }
  createdExperiments: Array<{ organizationId: string; name: string; serviceName: string; profile: { description?: string } }> = [];
  async createExperiment(organizationId: string, name: string, serviceName: string, profile: { description?: string } = {}): Promise<ExperimentDto> {
    this.createdExperiments.push({ organizationId, name, serviceName, profile });
    return { id: "exp-1", organizationId, name, serviceName, myRole: "org_admin", permissions: permissionsOf("org_admin"), organizationTheme: NO_THEME };
  }
  async addExperimentMember(): Promise<void> {}
  experimentMembers: MembersResponseDto["members"] = [];
  async listExperimentMembers(): Promise<MembersResponseDto> {
    return { members: this.experimentMembers, pendingInvitations: [] };
  }
  async listApiKeys(): Promise<ApiKeyDto[]> {
    return [];
  }
  async createApiKey(experimentId: string): Promise<ApiKeyDto & { plaintext: string }> {
    return { id: "key-1", experimentId, keyPrefix: "mtk_test", createdAt: new Date().toISOString(), lastUsedAt: null, plaintext: "mtk_test-plaintext" };
  }
  async revokeApiKey(): Promise<void> {}
  async listAccessTokens(): Promise<AccessTokenDto[]> {
    return [];
  }
  async createAccessToken(name: string, _expiresInDays: number): Promise<AccessTokenDto & { plaintext: string }> {
    return { id: "t1", name, tokenPrefix: "mt_pat_abcd", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-04-01T00:00:00.000Z", lastUsedAt: null, plaintext: "mt_pat_abcdsecret" };
  }
  async revokeAccessToken(_tokenId: string): Promise<void> {}
  async listCustomMetrics(): Promise<SavedCustomMetricDto[]> {
    return [];
  }
  async createCustomMetric(experimentId: string, name: string, definition: CustomMetricDefinitionDto): Promise<SavedCustomMetricDto> {
    return { id: "metric-1", name, definition, createdAt: new Date().toISOString() };
  }
  async deleteCustomMetric(): Promise<void> {}
  /** Ediciones del catálogo de las Custom charts (ADR-078), como las guarda la API. */
  chartCatalog: ChartCatalogEntryDto[] = [];
  catalogCalls: Array<{ method: string; args: unknown[] }> = [];
  catalogError: Error | null = null;
  async listChartCatalog(): Promise<ChartCatalogEntryDto[]> {
    return this.chartCatalog;
  }
  async saveChartCatalogEntry(experimentId: string, entry: { kind: "step" | "attribute"; key: string; displayName: string | null; visibility?: "auto" | "shown" | "hidden" }): Promise<ChartCatalogEntryDto | null> {
    this.catalogCalls.push({ method: "save", args: [experimentId, entry] });
    if (this.catalogError) throw this.catalogError;
    const rest = this.chartCatalog.filter((e) => !(e.kind === entry.kind && e.key === entry.key));
    const visibility = entry.visibility ?? "auto";
    if (entry.displayName === null && visibility === "auto") {
      this.chartCatalog = rest;
      return null;
    }
    const saved: ChartCatalogEntryDto = { kind: entry.kind, key: entry.key, displayName: entry.displayName, visibility, updatedAt: "2026-10-09T10:00:00.000Z" };
    this.chartCatalog = [...rest, saved];
    return saved;
  }
  async deleteChartCatalogEntry(experimentId: string, kind: "step" | "attribute", key: string): Promise<void> {
    this.catalogCalls.push({ method: "delete", args: [experimentId, kind, key] });
    this.chartCatalog = this.chartCatalog.filter((e) => !(e.kind === kind && e.key === key));
  }
  scoreConfigs: ScoreConfigDto[] = [];
  async listScoreConfigs(_experimentId: string, includeArchived = false): Promise<ScoreConfigDto[]> {
    return this.scoreConfigs.filter((c) => includeArchived || !c.archivedAt);
  }
  async createScoreConfig(_experimentId: string, input: NewScoreConfigInput): Promise<ScoreConfigDto> {
    const now = new Date().toISOString();
    const config: ScoreConfigDto = {
      id: `cfg-${this.scoreConfigs.length + 1}`,
      name: input.name,
      dataType: input.dataType,
      minValue: input.minValue ?? null,
      maxValue: input.maxValue ?? null,
      categories: input.categories ?? null,
      description: input.description ?? null,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    this.scoreConfigs.push(config);
    return config;
  }
  async updateScoreConfig(_experimentId: string, configId: string, patch: ScoreConfigPatchInput): Promise<ScoreConfigDto> {
    const config = this.scoreConfigs.find((c) => c.id === configId)!;
    Object.assign(config, patch);
    return config;
  }
  async archiveScoreConfig(_experimentId: string, configId: string): Promise<ScoreConfigDto> {
    const config = this.scoreConfigs.find((c) => c.id === configId)!;
    config.archivedAt = new Date().toISOString();
    return config;
  }
  evaluatorTargets: Array<{ evaluatorName: string; targetPassRate: number; updatedAt: string }> = [];
  async listEvaluatorTargets(): Promise<EvaluatorTargetDto[]> {
    return this.evaluatorTargets;
  }
  async setEvaluatorTarget(_experimentId: string, evaluatorName: string, targetPassRate: number): Promise<EvaluatorTargetDto> {
    const row = { evaluatorName, targetPassRate, updatedAt: "2026-12-18T00:00:00.000Z" };
    this.evaluatorTargets = [...this.evaluatorTargets.filter((t) => t.evaluatorName !== evaluatorName), row];
    return row;
  }
  async removeEvaluatorTarget(_experimentId: string, evaluatorName: string): Promise<void> {
    this.evaluatorTargets = this.evaluatorTargets.filter((t) => t.evaluatorName !== evaluatorName);
  }
  async unarchiveScoreConfig(_experimentId: string, configId: string): Promise<ScoreConfigDto> {
    const config = this.scoreConfigs.find((c) => c.id === configId)!;
    config.archivedAt = null;
    return config;
  }
  async listMetricReports(): Promise<MetricReportSummaryDto[]> {
    return [];
  }
  async createMetricReport(experimentId: string, name: string): Promise<MetricReportSummaryDto> {
    return { id: "report-1", name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  }
  async getMetricReport(experimentId: string, reportId: string): Promise<MetricReportDto> {
    return { id: reportId, name: "report", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), layout: { tabs: [{ id: "tab-1", title: "", sections: [{ id: "section-1", title: null, blocks: [] }] }] }, charts: [] };
  }
  async renameMetricReport(experimentId: string, reportId: string, name: string): Promise<MetricReportDto> {
    return { id: reportId, name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), layout: { tabs: [{ id: "tab-1", title: "", sections: [{ id: "section-1", title: null, blocks: [] }] }] }, charts: [] };
  }
  async deleteMetricReport(): Promise<void> {}
  async setMetricReportLayout(experimentId: string, reportId: string, _layout: ReportLayout): Promise<MetricReportDto> {
    return { id: reportId, name: "report", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), layout: { tabs: [{ id: "tab-1", title: "", sections: [{ id: "section-1", title: null, blocks: [] }] }] }, charts: [] };
  }
  async sendMetricReportEmail(): Promise<void> {}
}

export function summary(overrides: Partial<TraceSummaryDto> = {}): TraceSummaryDto {
  return {
    traceId: "a".repeat(32),
    rootSpanName: "agente",
    serviceName: "svc",
    startTime: new Date().toISOString(),
    durationMs: 120,
    status: "ok",
    spanCount: 3,
    errorCount: 0,
    totalTokens: 0,
    input: null,
    output: null,
    error: null,
    conversationId: null, revision: null, prompts: [],
    ...overrides,
  };
}

export function conversation(overrides: Partial<ConversationSummaryDto> = {}): ConversationSummaryDto {
  return {
    conversationId: "conv-1",
    prompts: [],
    serviceNames: ["svc"],
    startTime: "2026-09-26T12:00:00.000Z",
    lastActivity: "2026-09-26T12:05:00.000Z",
    turnCount: 2,
    errorTurns: 0,
    failedSpans: 0,
    totalTokens: 0,
    activeMs: 100,
    title: null,
    lastOutput: null,
    costUsd: null,
    story: { toolCalls: 0, tools: [], failedTools: [], retrievals: 0, guardrailBlocks: 0 },
    harness: null, permissionsDenied: 0, sandboxCount: 0,
    ...overrides,
  };
}

export function spanRow(overrides: Partial<SpanRowDto> = {}): SpanRowDto {
  return {
    spanId: "b".repeat(16),
    traceId: "a".repeat(32),
    parentSpanId: null,
    conversationId: null,
    name: "tool.search",
    kind: "tool",
    serviceName: "svc",
    startTime: "2026-09-26T12:00:00.000Z",
    durationMs: 50,
    status: "ok",
    model: null,
    totalTokens: null,
    costUsd: null,
    input: null,
    output: null,
    ...overrides,
  };
}

export function node(overrides: Partial<SpanNodeDto> = {}): SpanNodeDto {
  return {
    spanId: "s1",
    parentSpanId: null,
    name: "span",
    kind: "chain",
    serviceName: "svc",
    startTime: "2026-09-26T12:00:00.000Z",
    offsetMs: 0,
    durationMs: 10,
    status: { code: "ok", message: null },
    orphan: false,
    genAi: null,
    costUsd: null,
    content: null,
    framework: null,
    attributes: {},
    events: [],
    children: [],
    ...overrides,
  };
}

export function traceDetail(overrides: Partial<TraceDetailResponse> = {}): TraceDetailResponse {
  return {
    traceId: "a".repeat(32),
    startTime: "2026-09-26T12:00:00.000Z",
    durationMs: 120,
    status: "ok",
    spanCount: 1,
    errorCount: 0,
    totalTokens: 0,
    totalCostUsd: 0,
    truncated: false,
    conversationId: null, revision: null,
    framework: null,
    roots: [node()],
    ...overrides,
  };
}

export function scoreAggregate(overrides: Partial<ScoreAggregateDto> = {}): ScoreAggregateDto {
  return { name: "exact_match", dataType: "boolean", passRate: 0.66, average: null, count: 3, judges: [], ...overrides };
}

export function datasetDto(overrides: Partial<DatasetDto> = {}): DatasetDto {
  return {
    id: "ds-1",
    name: "toy-agent-smoke-test",
    category: null,
    folderId: null,
    createdAt: "2026-09-30T22:45:54Z",
    runCount: 1,
    versionCount: 1,
    latestVersionMajor: 1,
    latestVersionMinor: 0,
    itemCount: 3,
    updatedAt: "2026-09-30T22:45:54Z",
    lastRun: { id: "run-1", name: "toy-agent-v1", createdAt: "2026-09-30T22:45:54Z", itemCount: 3, aggregates: [scoreAggregate()] },
    ...overrides,
  };
}

export function datasetVersionDto(overrides: Partial<DatasetVersionDto> = {}): DatasetVersionDto {
  return { id: "ver-1", major: 1, minor: 0, note: null, createdByEmail: "maria@example.com", createdAt: "2026-09-30T22:45:54Z", itemCount: 3, addedCount: 0, modifiedCount: 0, removedCount: 0, ...overrides };
}

export function datasetItemDto(overrides: Partial<DatasetItemDto> = {}): DatasetItemDto {
  return {
    id: "item-1",
    datasetVersionId: "ver-1",
    input: "2+2?",
    expectedOutput: "4",
    metadata: null,
    origin: { kind: "manual" },
    createdByEmail: "maria@example.com",
    createdAt: "2026-09-30T22:45:54Z",
    updatedByEmail: null,
    updatedAt: null,
    deletedByEmail: null,
    deletedAt: null,
    ...overrides,
  };
}

export function datasetRunSummary(overrides: Partial<DatasetRunSummaryDto> = {}): DatasetRunSummaryDto {
  return { id: "run-1", name: "toy-agent-v1", versionMajor: 1, versionMinor: 0, itemCount: 3, status: "completed", createdAt: "2026-09-30T22:45:54Z", revision: null, revisionDirty: null, runGroup: null, kind: "quality", aggregates: [scoreAggregate()], ...overrides };
}

export function runListItem(overrides: Partial<RunListItemDto> = {}): RunListItemDto {
  return { ...datasetRunSummary(), datasetId: "ds-1", datasetName: "toy-agent-smoke-test", ...overrides };
}

export function datasetRunItem(overrides: Partial<DatasetRunItemResultDto> = {}): DatasetRunItemResultDto {
  return {
    itemIndex: 0,
    input: "2+2?",
    expectedOutput: "4",
    output: "4",
    traceId: "abc123",
    error: null,
    scores: [{ name: "exact_match", value: "true", dataType: "boolean", source: "code", comment: null }],
    telemetry: null,
    ...overrides,
  };
}

/** Implementación en memoria del puerto: prueba la UI sin red. */
export const NO_MONTH_COST: MonthCostDto = { month: "2026-10-01", spentUsd: 0, projectedUsd: null, daily: [] };

export class FakeTraceApi implements TraceApi {
  forExperiment(): TraceApi {
    return this;
  }
  pages: TraceListResponse[] = [{ items: [], nextCursor: null }];
  listCalls: ListTracesParams[] = [];
  detail: TraceDetailResponse | Error | null = null;
  services = ["svc-a", "svc-b"];
  overview: OverviewResponse | null = null;
  usageByExperiment: ExperimentUsageResponse["items"] = [];
  modelPricing: ModelPricingResponse["items"] = [];

  async listTraces(params: ListTracesParams) {
    this.listCalls.push(params);
    const index = params.cursor ? Number(params.cursor) : 0;
    return this.pages[index] ?? { items: [], nextCursor: null };
  }
  spanPages: SpanListResponse[] = [{ items: [], nextCursor: null }];
  spanCalls: ListSpansParams[] = [];
  async listSpans(params: ListSpansParams) {
    this.spanCalls.push(params);
    return this.spanPages[params.cursor ? Number(params.cursor) : 0] ?? { items: [], nextCursor: null };
  }
  conversationPages: ConversationListResponse[] = [{ items: [], nextCursor: null }];
  conversationCalls: ListConversationsParams[] = [];
  conversationDetail: ConversationDetailResponse | Error | null = null;
  transcript: TranscriptResponse | Error | null = null;
  transcriptCalls = 0;
  conversationDetailCalls: { id: string; limit?: number; cursor?: string }[] = [];

  async listConversations(params: ListConversationsParams) {
    this.conversationCalls.push(params);
    return this.conversationPages[params.cursor ? Number(params.cursor) : 0] ?? { items: [], nextCursor: null };
  }
  async getTranscript() {
    this.transcriptCalls += 1;
    if (this.transcript instanceof Error) throw this.transcript;
    if (!this.transcript) throw new Error("no transcript configured");
    return this.transcript;
  }
  async getConversation(id: string, params: { limit?: number; cursor?: string } = {}) {
    this.conversationDetailCalls.push({ id, ...params });
    if (this.conversationDetail instanceof Error) throw this.conversationDetail;
    if (!this.conversationDetail) throw new Error("no conversation configured");
    return this.conversationDetail;
  }

  conversationTree: ConversationTreeResponse | Error | null = null;
  conversationTreeCalls: { id: string; limit?: number; cursor?: string }[] = [];
  async getConversationTree(id: string, params: { limit?: number; cursor?: string } = {}) {
    this.conversationTreeCalls.push({ id, ...params });
    if (this.conversationTree instanceof Error) throw this.conversationTree;
    if (!this.conversationTree) throw new Error("no conversation tree configured");
    return this.conversationTree;
  }

  // ---- colas de anotación (ADR-039) ----
  queues: AnnotationQueueListItemDto[] = [];
  queueDetail: AnnotationQueueDetailResponse | null = null;
  queueItems: QueueItemDto[] = [];
  /** items que `next` va entregando, en orden; vacío = no queda nada */
  nextItems: QueueItemDto[] = [];
  createdQueues: NewAnnotationQueueBody[] = [];
  queuePatches: Array<{ queueId: string; patch: AnnotationQueuePatchBody }> = [];
  addedToQueue: Array<{ queueId: string; body: AddQueueItemsBody }> = [];
  completed: Array<{ queueId: string; itemId: string; labels: QueueLabelBody[] }> = [];
  skipped: string[] = [];
  unreviewable: string[] = [];
  lowRated: LowRatedResponse = { count: 0, items: [] };
  ratings: AnnotationRatingsResponse["items"] = [];
  async getAnnotationRatings(): Promise<AnnotationRatingsResponse> {
    return { items: this.ratings };
  }
  feedback: TraceFeedbackResponse = { votes: [], alignment: "unknown" };
  feedbackRatings: FeedbackRatingsResponse["items"] = [];
  feedbackOverview: FeedbackOverviewResponse = { summary: { total: 0, up: 0, down: 0, satisfaction: null, ratedTraces: 0 }, days: [], alignment: { aligned: 0, misaligned: 0 }, recentDown: [] };
  async getTraceFeedback(): Promise<TraceFeedbackResponse> {
    return this.feedback;
  }
  sentFeedback: Array<{ traceId: string; rating: 1 | -1; comment?: string | null }> = [];
  async submitTraceFeedback(traceId: string, vote: { rating: 1 | -1; comment?: string | null }): Promise<TraceFeedbackResponse> {
    this.sentFeedback.push({ traceId, ...vote });
    return this.feedback;
  }
  async getFeedbackRatings(): Promise<FeedbackRatingsResponse> {
    return { items: this.feedbackRatings };
  }
  errorOverview: ErrorOverviewResponse = { range: { from: "", to: "" }, previousRange: null, totals: { occurrences: 0, tracesWithErrors: 0, conversationsWithErrors: 0, totalTraces: 0, totalConversations: 0 }, categories: [] };
  async getErrorOverview(): Promise<ErrorOverviewResponse> {
    return this.errorOverview;
  }
  memPatterns: MemPatternsResponse = { runAt: null, episodes: 0, failed: 0, unexplained: 0, goalClusters: 0, findings: [] };
  memReadiness: MemReadinessResponse = { conversations: 0, withSignal: 0, environments: [], lastAnalysisAt: null, problems: 0, aiModelConfigured: false };
  async getMemReadiness(): Promise<MemReadinessResponse> {
    return this.memReadiness;
  }
  async getMemPatterns(): Promise<MemPatternsResponse> {
    return this.memPatterns;
  }
  async getFeedbackOverview(): Promise<FeedbackOverviewResponse> {
    return this.feedbackOverview;
  }
  async getLowRated(): Promise<LowRatedResponse> {
    return this.lowRated;
  }
  async listAnnotationQueues(): Promise<AnnotationQueuesListResponse> {
    return { items: this.queues };
  }
  async createAnnotationQueue(body: NewAnnotationQueueBody): Promise<AnnotationQueueDto> {
    this.createdQueues.push(body);
    return { id: "q-new", name: body.name, instructions: body.instructions ?? null, requiredAnnotations: body.requiredAnnotations, prioritization: body.prioritization ?? "fifo", reviewerIds: body.reviewerIds, rubric: body.rubric, createdAt: "2026-10-03T00:00:00.000Z", archivedAt: null };
  }
  reviewerCandidates: ReviewerCandidatesResponse["candidates"] = [];
  async listReviewerCandidates(): Promise<ReviewerCandidatesResponse> {
    return { candidates: this.reviewerCandidates };
  }
  async getAnnotationQueue(): Promise<AnnotationQueueDetailResponse> {
    if (!this.queueDetail) throw new Error("no queue detail configured");
    return this.queueDetail;
  }
  async updateAnnotationQueue(queueId: string, patch: AnnotationQueuePatchBody): Promise<AnnotationQueueDetailResponse> {
    this.queuePatches.push({ queueId, patch });
    return this.getAnnotationQueue();
  }
  async listAnnotationQueueItems(): Promise<QueueItemsResponse> {
    return { items: this.queueItems };
  }
  async addAnnotationQueueItems(queueId: string, body: AddQueueItemsBody): Promise<AddQueueItemsResponse> {
    this.addedToQueue.push({ queueId, body });
    return { added: 1, duplicates: 0 };
  }
  async nextAnnotationQueueItem(): Promise<NextQueueItemResponse> {
    return { item: this.nextItems.shift() ?? null };
  }
  async completeAnnotationQueueItem(queueId: string, itemId: string, labels: QueueLabelBody[]): Promise<QueueItemDto> {
    this.completed.push({ queueId, itemId, labels });
    return { ...queueItemDto({ id: itemId }), status: "completed" };
  }
  async skipAnnotationQueueItem(_queueId: string, itemId: string): Promise<QueueItemDto> {
    this.skipped.push(itemId);
    return queueItemDto({ id: itemId });
  }
  async markAnnotationQueueItemUnreviewable(_queueId: string, itemId: string): Promise<QueueItemDto> {
    this.unreviewable.push(itemId);
    return { ...queueItemDto({ id: itemId }), status: "skipped" };
  }

  traceQueues: TraceQueuesResponse = { items: [] };
  removedItems: string[] = [];
  queueConversation: Array<{ role: "user" | "assistant"; text: string }> | null = null;

  async getQueueItemConversation() {
    return { messages: this.queueConversation };
  }

  async removeQueueItem(_queueId: string, itemId: string): Promise<void> {
    this.removedItems.push(itemId);
  }

  async listTraceQueues(): Promise<TraceQueuesResponse> {
    return this.traceQueues;
  }
  queueResults: QueueResultsResponse = { configs: [], total: 0, items: [] };
  resolutions: Array<{ queueId: string; itemId: string; configId: string; body: ResolveQueueItemBody }> = [];
  clearedResolutions: Array<{ itemId: string; configId: string }> = [];
  async getQueueResults(): Promise<QueueResultsResponse> {
    return this.queueResults;
  }
  async resolveQueueItem(queueId: string, itemId: string, configId: string, body: ResolveQueueItemBody): Promise<QueueResolutionDto> {
    this.resolutions.push({ queueId, itemId, configId, body });
    return { value: String(body.value), expectedOutput: body.expectedOutput ?? null, resolvedBy: "u-1", resolvedAt: "2026-10-04T00:00:00.000Z" };
  }
  async clearQueueResolution(_queueId: string, itemId: string, configId: string): Promise<void> {
    this.clearedResolutions.push({ itemId, configId });
  }

  annotations: TraceAnnotationsResponse = { annotations: [], scores: [] };
  savedAnnotations: SaveAnnotationBody[] = [];
  retractions: Array<{ traceId: string; configId: string; spanId?: string | null; annotatorId?: string }> = [];
  async listTraceAnnotations() {
    return this.annotations;
  }
  async saveTraceAnnotation(_traceId: string, body: SaveAnnotationBody) {
    this.savedAnnotations.push(body);
    return this.annotations;
  }
  async retractTraceAnnotation(traceId: string, configId: string, options: { spanId?: string | null; annotatorId?: string } = {}) {
    this.retractions.push({ traceId, configId, ...options });
  }

  traceCalls = 0;
  async getTrace() {
    this.traceCalls += 1;
    if (this.detail instanceof Error) throw this.detail;
    if (!this.detail) throw new Error("no detail configured");
    return this.detail;
  }
  async getOverview(_p: RangeParams & { service?: string }) {
    if (!this.overview) throw new Error("no overview configured");
    return this.overview;
  }
  overviewByExperiment: Record<string, OverviewResponse> = {};
  async getOverviewForExperiment(experimentId: string, _p: RangeParams & { service?: string }) {
    const found = this.overviewByExperiment[experimentId];
    if (!found) throw new Error(`no overview configured for ${experimentId}`);
    return found;
  }
  costSplit: CostSplitResponse = { groupBy: "user", range: { from: "", to: "" }, items: [] };
  costSplitCalls: CostSplitGroup[] = [];
  async getCostSplit(p: RangeParams & { groupBy: CostSplitGroup }): Promise<CostSplitResponse> {
    this.costSplitCalls.push(p.groupBy);
    return { ...this.costSplit, groupBy: p.groupBy };
  }
  revisions: RevisionsResponse = { items: [] };
  async listRevisions(_p: RangeParams): Promise<RevisionsResponse> {
    return this.revisions;
  }
  sandboxes: SandboxListResponse = { items: [], total: 0, counts: { all: 0, running: 0, stopped: 0, no_signal: 0 }, harnesses: [] };
  sandboxDetail: SandboxDetailResponse | null = null;
  sandboxCalls: SandboxListParams[] = [];
  async listSandboxes(p: SandboxListParams): Promise<SandboxListResponse> {
    this.sandboxCalls.push(p);
    return this.sandboxes;
  }
  async getSandbox(): Promise<SandboxDetailResponse> {
    if (!this.sandboxDetail) throw new Error("no sandbox detail configured");
    return this.sandboxDetail;
  }
  async listServices(_p: RangeParams): Promise<ServicesResponse> {
    return { items: this.services };
  }
  async getUsageByExperiment(_p: RangeParams): Promise<ExperimentUsageResponse> {
    return { items: this.usageByExperiment };
  }
  async getModelPricing(): Promise<ModelPricingResponse> {
    return { items: this.modelPricing };
  }
  async getStepKinds(): Promise<StepKindsResponse> {
    return { items: [] };
  }
  async getAttributeValues(): Promise<AttributeValuesResponse> {
    return { items: [] };
  }
  async getAttributeKeys(): Promise<AttributeKeysResponse> {
    return { items: [] };
  }
  async queryCustomMetric(_definition: CustomMetricDefinitionDto): Promise<CustomMetricResultResponse> {
    return { points: [], timeseries: [] };
  }

  datasets: DatasetsListResponse = { items: [] };
  async listDatasets(): Promise<DatasetsListResponse> {
    return this.datasets;
  }
  datasetById: Record<string, DatasetDto> = {};
  async getDataset(datasetId: string): Promise<DatasetDto> {
    const found = this.datasetById[datasetId];
    if (!found) throw new Error(`no dataset configured for ${datasetId}`);
    return found;
  }
  createDatasetCalls: string[] = [];
  createDatasetCategories: (DatasetCategoryDto | null | undefined)[] = [];
  createdDataset: DatasetDto = datasetDto();
  async createDataset(name: string, category?: DatasetCategoryDto | null): Promise<DatasetDto> {
    this.createDatasetCalls.push(name);
    this.createDatasetCategories.push(category);
    return this.createdDataset;
  }
  setDatasetCategoryCalls: { datasetId: string; category: DatasetCategoryDto | null }[] = [];
  async setDatasetCategory(datasetId: string, category: DatasetCategoryDto | null): Promise<void> {
    this.setDatasetCategoryCalls.push({ datasetId, category });
  }
  updateDatasetCalls: { datasetId: string; patch: { name?: string; folderId?: string | null } }[] = [];
  async updateDataset(datasetId: string, patch: { name?: string; folderId?: string | null }): Promise<void> {
    this.updateDatasetCalls.push({ datasetId, patch });
  }
  duplicateDatasetCalls: string[] = [];
  duplicatedDataset: DatasetDto = datasetDto({ id: "ds-copy", name: "copy" });
  async duplicateDataset(datasetId: string): Promise<DatasetDto> {
    this.duplicateDatasetCalls.push(datasetId);
    return this.duplicatedDataset;
  }
  datasetFolders: DatasetFoldersListResponse = { items: [] };
  async listDatasetFolders(): Promise<DatasetFoldersListResponse> {
    return this.datasetFolders;
  }
  createDatasetFolderCalls: string[] = [];
  async createDatasetFolder(name: string): Promise<DatasetFolderDto> {
    this.createDatasetFolderCalls.push(name);
    return { id: "fo-new", name, createdAt: "2026-09-30T22:45:54Z", datasetCount: 0 };
  }
  renameDatasetFolderCalls: { folderId: string; name: string }[] = [];
  async renameDatasetFolder(folderId: string, name: string): Promise<void> {
    this.renameDatasetFolderCalls.push({ folderId, name });
  }
  deleteDatasetFolderCalls: string[] = [];
  async deleteDatasetFolder(folderId: string): Promise<void> {
    this.deleteDatasetFolderCalls.push(folderId);
  }
  deleteDatasetCalls: string[] = [];
  async deleteDataset(datasetId: string): Promise<void> {
    this.deleteDatasetCalls.push(datasetId);
  }

  datasetVersions: Record<string, DatasetVersionsListResponse> = {};
  async listDatasetVersions(datasetId: string): Promise<DatasetVersionsListResponse> {
    return this.datasetVersions[datasetId] ?? { items: [] };
  }
  datasetVersionItemsWithDeleted: Record<string, DatasetItemsListResponse> = {};
  async listDatasetVersionItemsWithDeleted(_datasetId: string, versionId: string): Promise<DatasetItemsListResponse> {
    return this.datasetVersionItemsWithDeleted[versionId] ?? { items: [] };
  }

  datasetItems: Record<string, DatasetItemsListResponse> = {};
  /** Clave: `${versionId}:${againstVersionId ?? ""}`. */
  datasetVersionDiffs: Record<string, DatasetVersionDiffResponse> = {};
  datasetVersionDiffCalls: Array<{ versionId: string; againstVersionId?: string }> = [];
  async getDatasetVersionDiff(_datasetId: string, versionId: string, againstVersionId?: string): Promise<DatasetVersionDiffResponse> {
    this.datasetVersionDiffCalls.push({ versionId, againstVersionId });
    return this.datasetVersionDiffs[`${versionId}:${againstVersionId ?? ""}`] ?? { base: null, target: { id: versionId, major: 1, minor: 0 }, unchangedCount: 0, changes: [] };
  }
  async listDatasetItems(datasetId: string): Promise<DatasetItemsListResponse> {
    return this.datasetItems[datasetId] ?? { items: [] };
  }
  promoteCalls: { datasetId: string; body: PromoteTracesBody }[] = [];
  promoteResult: PromoteTracesResponse = { added: [], skipped: [], version: null };
  async promoteTracesToDataset(datasetId: string, body: PromoteTracesBody): Promise<PromoteTracesResponse> {
    this.promoteCalls.push({ datasetId, body });
    return this.promoteResult;
  }
  createDatasetItemCalls: { datasetId: string; item: unknown }[] = [];
  createdDatasetItem: DatasetItemDto = datasetItemDto();
  async createDatasetItem(datasetId: string, item: unknown): Promise<DatasetItemDto> {
    this.createDatasetItemCalls.push({ datasetId, item });
    return this.createdDatasetItem;
  }
  updateDatasetItemCalls: { datasetId: string; itemId: string; patch: unknown }[] = [];
  updatedDatasetItem: DatasetItemDto = datasetItemDto();
  async updateDatasetItem(datasetId: string, itemId: string, patch: unknown): Promise<DatasetItemDto> {
    this.updateDatasetItemCalls.push({ datasetId, itemId, patch });
    return this.updatedDatasetItem;
  }
  generationInfo = { configured: true, model: "test-model", provider: "llm.test" };
  generatedDrafts: Array<{ input: unknown; expectedOutput: unknown }> = [];
  generateCalls: unknown[] = [];
  acceptCalls: unknown[] = [];
  async getGenerationInfo() {
    return this.generationInfo;
  }
  async generateDatasetItems(_datasetId: string, body: { itemIds: string[] }) {
    this.generateCalls.push(body);
    return { model: this.generationInfo.model, drafts: this.generatedDrafts, seedItemIds: body.itemIds };
  }
  async acceptGeneratedItems(_datasetId: string, body: unknown): Promise<DatasetItemsListResponse> {
    this.acceptCalls.push(body);
    return { items: [] };
  }

  commitDatasetChangesCalls: { datasetId: string; changes: CommitDatasetChangesBody }[] = [];
  commitDatasetChangesError: Error | null = null;
  async commitDatasetChanges(datasetId: string, changes: CommitDatasetChangesBody): Promise<DatasetItemsListResponse> {
    this.commitDatasetChangesCalls.push({ datasetId, changes });
    if (this.commitDatasetChangesError) throw this.commitDatasetChangesError;
    return this.datasetItems[datasetId] ?? { items: [] };
  }
  deleteDatasetItemCalls: { datasetId: string; itemId: string }[] = [];
  async deleteDatasetItem(datasetId: string, itemId: string): Promise<void> {
    this.deleteDatasetItemCalls.push({ datasetId, itemId });
  }

  datasetRuns: Record<string, DatasetRunsListResponse> = {};
  async listDatasetRuns(datasetId: string): Promise<DatasetRunsListResponse> {
    return this.datasetRuns[datasetId] ?? { items: [] };
  }
  runs: RunsListResponse = { items: [] };
  async listRuns(): Promise<RunsListResponse> {
    return this.runs;
  }
  // ---- ruido de las evaluaciones (ADR-097) ----
  runVariability: RunVariabilityResponse | Error = { group: null, executions: [], evaluators: [], instability: [], unstableItems: [] };
  async getRunVariability(): Promise<RunVariabilityResponse> {
    if (this.runVariability instanceof Error) throw this.runVariability;
    return this.runVariability;
  }
  noiseComparison: RunNoiseComparisonResponse | Error = { baseline: { runId: "a", executions: 1 }, candidate: { runId: "b", executions: 1 }, evaluators: [] };
  noiseComparisonCalls: Array<[string, string]> = [];
  async compareRunsNoise(baselineId: string, candidateId: string): Promise<RunNoiseComparisonResponse> {
    this.noiseComparisonCalls.push([baselineId, candidateId]);
    if (this.noiseComparison instanceof Error) throw this.noiseComparison;
    return this.noiseComparison;
  }
  // ---- acuerdo juez-humano / inter-anotador (ADR-040) ----
  judgeHumanAgreement: JudgeHumanAgreementResponse | Error = { scope: { type: "run", id: "run-1", traceTargets: 0 }, metrics: [], unmatched: { judgeOnly: [], humanOnly: [] } };
  judgeHumanCalls: Array<{ scope: AgreementScope; name?: string }> = [];
  async getJudgeHumanAgreement(scope: AgreementScope, name?: string): Promise<JudgeHumanAgreementResponse> {
    this.judgeHumanCalls.push({ scope, name });
    if (this.judgeHumanAgreement instanceof Error) throw this.judgeHumanAgreement;
    return this.judgeHumanAgreement;
  }
  interAnnotatorAgreement: InterAnnotatorAgreementResponse | Error = { scope: { type: "queue", id: "q-1" }, metrics: [] };
  async getInterAnnotatorAgreement(): Promise<InterAnnotatorAgreementResponse> {
    if (this.interAnnotatorAgreement instanceof Error) throw this.interAnnotatorAgreement;
    return this.interAnnotatorAgreement;
  }
  datasetRunDetail: DatasetRunDetailResponse | Error | null = null;
  async getDatasetRun(): Promise<DatasetRunDetailResponse> {
    if (this.datasetRunDetail instanceof Error) throw this.datasetRunDetail;
    if (!this.datasetRunDetail) throw new Error("no dataset run configured");
    return this.datasetRunDetail;
  }
}

export function queueItemDto(overrides: Partial<QueueItemDto> = {}): QueueItemDto {
  return { id: "item-1", targetType: "trace", traceId: "trace-abc", datasetRunId: null, itemIndex: null, status: "pending", population: "manual", addedAt: "2026-10-03T00:00:00.000Z", completedAt: null, ...overrides };
}

export function queueResultItem(overrides: Partial<QueueResultItemDto> = {}): QueueResultItemDto {
  return { ...queueItemDto({ status: "completed" }), criteria: [], needsResolution: false, promotedTo: [], question: null, ...overrides };
}

export function queueSummary(overrides: Partial<AnnotationQueueListItemDto> = {}): AnnotationQueueListItemDto {
  return {
    id: "q-1",
    name: "Chatbot answers",
    instructions: null,
    requiredAnnotations: 1,
    prioritization: "fifo",
    reviewerIds: ["u-1"],
    rubric: [{ configId: "cfg-1", required: true }],
    createdAt: "2026-10-03T00:00:00.000Z",
    archivedAt: null,
    progress: { pending: 3, completed: 1, skipped: 0 },
    toCurate: 0,
    assignedReviewers: [{ userId: "u-1", name: "Ana García", image: null }],
    isReviewer: true,
    ...overrides,
  };
}

export function scoreConfigDto(overrides: Partial<ScoreConfigDto> = {}): ScoreConfigDto {
  return { id: "cfg-1", name: "tone", dataType: "numeric", minValue: 1, maxValue: 5, categories: null, description: null, createdAt: "", updatedAt: "", archivedAt: null, ...overrides };
}

export function queueDetail(overrides: Partial<AnnotationQueueDetailResponse> = {}): AnnotationQueueDetailResponse {
  return { ...queueSummary(), configs: [scoreConfigDto()], reviewers: [], ...overrides };
}

// ── Registro de asistentes (ADR-053) ───────────────────────────────────────────────────────────────────────────
import type { AssistantApi } from "@/application/assistant-api";
import type { AccessGrantDto, AssistantPersonDto, AssistantCardDto, ConnectionDto, DeployPreviewDto, DeployRunDto, DeploymentSummaryDto, HealthCheckDto, HealthStatusDto } from "@contract";

export function deploymentDto(key: string, status: HealthStatusDto, overrides: Partial<DeploymentSummaryDto> = {}): DeploymentSummaryDto {
  const isProduction = key === "pro";
  return {
    id: `dep-${key}`, experimentId: "exp-1", environmentId: `env-${key}`, apiUrl: `https://${key}.acme.test/weather`, healthUrl: null, version: "v1.0.0", deployRef: null,
    authMethod: "oauth2", authProvider: "Entra ID", authAudience: null, healthCheckEnabled: true, healthIntervalSeconds: null, healthStatus: status,
    healthCheckedAt: "2026-10-05T11:59:30.000Z", healthStatusSince: "2026-10-05T10:00:00.000Z", healthLatencyMs: 112, healthConsecutiveFailures: 0,
    environment: { id: `env-${key}`, key, label: key.toUpperCase(), position: ["dev", "pre", "pro"].indexOf(key), isProduction, healthIntervalSeconds: 60 },
    access: { everyone: false, groups: 2, users: 1 },
    recent: { buckets: Array.from({ length: 36 }, (_, i) => (i % 9 === 0 ? null : status === "down" && i > 32 ? "down" : "up")) as DeploymentSummaryDto["recent"]["buckets"], uptimePercent: status === "down" ? 91.7 : 100 },
    ...overrides,
  };
}

export function assistantCard(overrides: Partial<AssistantCardDto> = {}): AssistantCardDto {
  const deployments = overrides.deployments ?? [deploymentDto("dev", "up"), deploymentDto("pro", "up")];
  return {
    experimentId: "exp-1", name: "weather-assistant", serviceName: "weather-assistant", description: "Answers forecast questions", owner: { id: "u1", name: "Marta F.", email: "m@acme.test", image: null },
    lifecycle: "active", chat: null, repo: null, risk: { level: null, intendedPurpose: "", knownLimitations: "", classifiedBy: null, classifiedAt: null }, createdAt: "2026-09-12T00:00:00.000Z", updatedAt: "2026-09-12T00:00:00.000Z",
    connectionCounts: { mcpServers: 2, tools: 7, agents: 1, toReview: 0 }, mcpServerNames: ["weather-mcp", "geocoding-mcp"], members: { total: 2, preview: [{ userId: "u1", name: "Marta Fernández", email: "m@acme.test", image: "https://photos.example/marta.png", role: "technical" }, { userId: "u2", name: null, email: "luis@acme.test", image: null, role: "business" }] }, status: "up", ...overrides, deployments,
  };
}

export function connectionDto(overrides: Partial<ConnectionDto> = {}): ConnectionDto {
  return {
    id: "c1", kind: "tool", name: "get_forecast", via: "weather-mcp", peerExperimentId: null, declared: true, status: "approved",
    firstSeenAt: "2026-10-01T00:00:00.000Z", lastSeenAt: "2026-10-05T11:59:00.000Z", decidedBy: null, decidedAt: null, note: null, evidenceTraceId: null, usage: { calls: 120, errors: 3 }, ...overrides,
  };
}

/** Puerto de asistentes en memoria: guarda las llamadas de escritura para que las pruebas las comprueben. */
export class FakeAssistantApi implements AssistantApi {
  calls: Array<{ method: string; args: unknown[] }> = [];
  catalog: AssistantCardDto[] = [];
  card: AssistantCardDto = assistantCard();
  connections: ConnectionDto[] = [];
  grants: AccessGrantDto[] = [];
  history: HealthCheckDto[] = [];
  private record(method: string, ...args: unknown[]) {
    this.calls.push({ method, args });
  }
  async listCatalog() { return this.catalog; }
  async getAssistant() { return this.card; }
  async updateAssistant(experimentId: string, patch: unknown) { this.record("updateAssistant", experimentId, patch); return this.card; }
  async classifyRisk(experimentId: string, input: unknown) { this.record("classifyRisk", experimentId, input); return this.card; }
  async listEnvironments() { return [{ id: "env-pre", key: "pre", label: "PRE", position: 1, isProduction: false, healthIntervalSeconds: 300 }]; }
  async createDeployment(experimentId: string, key: string, input: unknown) { this.record("createDeployment", experimentId, key, input); return deploymentDto(key, "unknown"); }
  async updateDeployment(experimentId: string, id: string, patch: unknown) { this.record("updateDeployment", experimentId, id, patch); return deploymentDto("pro", "up"); }
  async deleteDeployment(experimentId: string, id: string) { this.record("deleteDeployment", experimentId, id); }
  chatReply: string | Error = "Sunny, 21 °C";
  async chat(experimentId: string, deploymentId: string, message: string, sessionId: string | null) {
    this.record("chat", experimentId, deploymentId, message, sessionId);
    if (this.chatReply instanceof Error) throw this.chatReply;
    return { reply: this.chatReply, sessionId: "s-1", traceId: this.chatTraceId, latencyMs: 30 };
  }
  chatTraceId: string | null = null;
  async sendFeedback(experimentId: string, traceId: string, rating: 1 | -1) { this.record("sendFeedback", experimentId, traceId, rating); }
  preview: DeployPreviewDto | Error = { ref: "main", sha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", environment: "pro", gate: { allowed: true, verdict: "allowed", sha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", requiredRuns: 1, reason: "The evaluation of this commit passes.", runs: [] } };
  deploys: DeployRunDto[] = [];
  async previewDeploy(experimentId: string, id: string) { this.record("previewDeploy", experimentId, id); if (this.preview instanceof Error) throw this.preview; return this.preview; }
  async deploy(experimentId: string, id: string, bypassReason: string | null): Promise<DeployRunDto> {
    this.record("deploy", experimentId, id, bypassReason);
    return { id: "dr-1", deploymentId: id, commitSha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", ref: "main", requestedBy: "u1", status: "running", gateVerdict: "allowed", gateBypassed: bypassReason !== null, bypassReason, providerRunUrl: null, error: null, createdAt: "2026-10-07T10:00:00Z", finishedAt: null };
  }
  async listDeploys() { return this.deploys; }
  ciConfigured = false;
  async getCiCredential(experimentId: string) { return { configured: this.ciConfigured, updatedAt: this.ciConfigured ? "2026-12-23T10:00:00Z" : null, matchesRepo: this.ciConfigured, webhookPath: `/api/v1/webhooks/gitlab/${experimentId}` }; }
  async saveCiCredential(experimentId: string, token: string) { this.record("saveCiCredential", experimentId, token); this.ciConfigured = true; return { ...(await this.getCiCredential(experimentId)), webhookSecret: "hook-secret" }; }
  async deleteCiCredential(experimentId: string) { this.record("deleteCiCredential", experimentId); this.ciConfigured = false; }
  security: AgentSecurityDto | Error = emptySecurity();
  funnel: import("@contract").FailureFunnelResponse = { scanned: 0, truncated: false, counts: { failed: 0, reviewed: 0, in_dataset: 0, fixed: 0 }, items: [] };
  async getFailureFunnel() { return this.funnel; }
  async getSecurity(experimentId: string, days: number) { this.record("getSecurity", experimentId, days); if (this.security instanceof Error) throw this.security; return { ...this.security, days }; }
  async checkDeploymentNow(experimentId: string, id: string) { this.record("checkDeploymentNow", experimentId, id); return deploymentDto("pro", "up"); }
  async getHealthHistory() { return this.history; }
  async listGrants() { return this.grants; }
  async addGrant(experimentId: string, deploymentId: string, input: unknown) { this.record("addGrant", experimentId, deploymentId, input); return { id: "g-new", deploymentId, subjectType: "everyone" as const, userId: null, user: null, externalGroup: null, memberCount: null, source: "manual" as const, syncedAt: null }; }
  people: AssistantPersonDto[] = [];
  async searchPeople(experimentId: string, query: string) { this.record("searchPeople", experimentId, query); return this.people; }
  async removeGrant(experimentId: string, deploymentId: string, grantId: string) { this.record("removeGrant", experimentId, deploymentId, grantId); }
  connectionRanges: Array<{ from: string; to: string } | undefined> = [];
  async listConnections(_experimentId: string, range?: { from: string; to: string }) { this.connectionRanges.push(range); return this.connections; }
  async declareConnection(experimentId: string, input: unknown) { this.record("declareConnection", experimentId, input); return connectionDto(); }
  async decideConnection(experimentId: string, id: string, status: string, note: string | null) { this.record("decideConnection", experimentId, id, status, note); return connectionDto({ id, status: status as ConnectionDto["status"] }); }
  driftRecipients: string[] = [];
  async getDriftRecipients() { return { recipients: this.driftRecipients }; }
  async setDriftRecipients(experimentId: string, recipients: string[]) { this.record("setDriftRecipients", experimentId, recipients); this.driftRecipients = recipients; return { recipients }; }
  async undeclareConnection(experimentId: string, id: string) { this.record("undeclareConnection", experimentId, id); }
  async syncConnections(experimentId: string) { this.record("syncConnections", experimentId); return { observed: 2 }; }
}

export function emptySecurity(): AgentSecurityDto {
  return { days: 30, events: { total: 0, blocked: 0, byDetector: [], byCategory: [], bySeverity: [], byAction: [], daily: [{ date: "2026-10-24", count: 0 }, { date: "2026-10-25", count: 0 }] }, redteam: { runs: [] } };
}

export class FakeLessonApi implements LessonApi {
  items: LessonSummaryDto[] = [];
  draftError: Error | null = null;
  calls: unknown[][] = [];
  detail: LessonDetailDto | null = null;
  effectItems: LessonEffectDto[] = [];
  cases: LessonTestCaseDto[] = [];
  async testCases(): Promise<LessonTestCaseDto[]> {
    return this.cases;
  }
  async test(_experimentId: string, _lessonId: string, input: { deploymentId: string; traceId: string }): Promise<LessonTestResponse> {
    this.calls.push(["test", input.deploymentId, input.traceId]);
    return { reply: "Shall I confirm?", traceId: null, applied: true };
  }
  async effects(): Promise<LessonEffectDto[]> {
    return this.effectItems;
  }
  async list() {
    return this.items;
  }
  async get() {
    return this.detail!;
  }
  async draft(_experimentId: string, input: { findingId: string }) {
    if (this.draftError) throw this.draftError;
    this.calls.push(["draft", input.findingId]);
    return { model: "test-model", draft: { title: "Ask for the city", situation: "", failure: "", guidance: "Ask for the city first.", match: { tools: ["search_flights"] } } };
  }
  async propose(_experimentId: string, input: NewLessonInput): Promise<LessonSummaryDto> {
    this.calls.push(["propose", input]);
    return lessonSummary("proposed", input);
  }
  async edit(_experimentId: string, _lessonId: string, content: LessonContentDto) {
    this.calls.push(["edit", content]);
    return lessonSummary("proposed", content);
  }
  async transition(_experimentId: string, _lessonId: string, to: LessonStatusDto) {
    this.calls.push(["transition", to]);
  }
  async activate(_experimentId: string, _lessonId: string, environment: string) {
    this.calls.push(["activate", environment]);
  }
  async deactivate(_experimentId: string, _lessonId: string, environment: string) {
    this.calls.push(["deactivate", environment]);
  }
}

export function lessonSummary(status: LessonStatusDto, content: Partial<LessonContentDto> = {}, environments: string[] = []): LessonSummaryDto {
  return {
    lesson: { id: "l1", status, source: "mem", currentVersion: 1, originMetrics: { findingId: "f1" }, createdAt: "2026-12-24T00:00:00Z", updatedAt: "2026-12-24T00:00:00Z" },
    current: { title: "Ask for the city", situation: "", failure: "", guidance: "Ask for the city first.", match: { tools: ["get_forecast"] }, ...content, version: 1 },
    environments,
  };
}
