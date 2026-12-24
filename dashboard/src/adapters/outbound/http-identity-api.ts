import type { LlmSettingsDto } from "@/application/identity-api";
import type { IncidentBody, IncidentDetailDto, IncidentDto, IncidentListDto } from "@contract";
import type { ReportLayout } from "@/domain/report-layout";
import type { AlertEventsPageDto, AlertRuleDto, AlertsOverviewDto, AuditPageDto, BudgetViewDto, ChartCatalogEntryDto, CustomMetricDefinitionDto, ModelMatchBody, ModelQualityCandidatesResponse, ModelQualityPendingResponse, ModelQualityResponse, ModelUsageResponse, NotificationsDto, PendingConnectionsResponse, OpenAlertsDto, PartnerClientDto, PartnerGrantDto, PartnershipDto, LevelChangePreviewDto, RetentionLevelDto, RetentionPolicyDto, ScoreConfigDto, EvaluatorTargetDto } from "@contract";
import { ApiError } from "@/application/trace-api";
import type {
  AccessTokenDto,
  AlertRuleBody,
  ApiKeyDto,
  BudgetBody,
  CurrentUser,
  ExperimentDto,
  ExternalMappingDto,
  IdentityApi,
  MembersResponseDto,
  MetricReportDto,
  MetricReportSummaryDto,
  NewScoreConfigInput,
  OrganizationDto,
  OrganizationIdentityDto,
  OrganizationThemeDto,
  ScimTokenDto,
  SavedCustomMetricDto,
  ScoreConfigPatchInput,
} from "@/application/identity-api";

type Fetch = typeof fetch;

/** Adapter HTTP del puerto IdentityApi contra `/api/v1` (ADR-013). */
export class HttpIdentityApi implements IdentityApi {
  constructor(
    private readonly baseUrl = "/api/v1",
    private readonly fetchFn: Fetch = (...args) => fetch(...args),
  ) {}

  async getMe(signal?: AbortSignal): Promise<CurrentUser | null> {
    const response = await this.fetchFn(`${this.baseUrl}/me`, { signal, headers: { Accept: "application/json" } });
    if (response.status === 401) return null;
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as CurrentUser;
  }

  async uploadAvatar(image: Blob, signal?: AbortSignal): Promise<{ image: string }> {
    const response = await this.fetchFn(`${this.baseUrl}/me/avatar`, { method: "PUT", body: image, headers: { "Content-Type": image.type, Accept: "application/json" }, signal });
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as { image: string };
  }

  async removeAvatar(signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}/me/avatar`, { method: "DELETE", signal });
    if (!response.ok) throw await toApiError(response);
  }

  async setAssistantMode(assistantMode: CurrentUser["assistantMode"], signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}/me/preferences`, { method: "PUT", body: JSON.stringify({ assistantMode: assistantMode ?? null }), headers: { "Content-Type": "application/json", Accept: "application/json" }, signal });
    if (!response.ok) throw await toApiError(response);
  }

  async uploadAssistantAvatar(organizationId: string, image: Blob, signal?: AbortSignal): Promise<{ image: string }> {
    const response = await this.fetchFn(`${this.baseUrl}/organizations/${encodeURIComponent(organizationId)}/assistant-avatar`, { method: "PUT", body: image, headers: { "Content-Type": image.type, Accept: "application/json" }, signal });
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as { image: string };
  }

  async removeAssistantAvatar(organizationId: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}/organizations/${encodeURIComponent(organizationId)}/assistant-avatar`, { method: "DELETE", signal });
    if (!response.ok) throw await toApiError(response);
  }

  async listOrganizations(signal?: AbortSignal): Promise<OrganizationDto[]> {
    const { items } = await this.get<{ items: OrganizationDto[] }>("/organizations", signal);
    return items;
  }

  createOrganization(name: string, signal?: AbortSignal): Promise<OrganizationDto> {
    return this.post<OrganizationDto>("/organizations", { name }, signal);
  }

  async addOrgAdmin(organizationId: string, email: string, signal?: AbortSignal): Promise<void> {
    await this.post(`/organizations/${encodeURIComponent(organizationId)}/members`, { email }, signal);
  }

  listOrgMembers(organizationId: string, signal?: AbortSignal): Promise<MembersResponseDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/members`, signal);
  }

  getLlmSettings(organizationId: string, signal?: AbortSignal): Promise<LlmSettingsDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/llm-settings`, signal);
  }

  saveLlmSettings(organizationId: string, body: { baseUrl: string; model: string; apiKey?: string }, signal?: AbortSignal): Promise<LlmSettingsDto> {
    return this.put(`/organizations/${encodeURIComponent(organizationId)}/llm-settings`, body, signal);
  }

  async deleteLlmSettings(organizationId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/organizations/${encodeURIComponent(organizationId)}/llm-settings`, signal);
  }

  updateOrganizationTheme(organizationId: string, theme: OrganizationThemeDto, signal?: AbortSignal): Promise<OrganizationDto> {
    return this.patch(`/organizations/${encodeURIComponent(organizationId)}/theme`, theme, signal);
  }

  getAlerts(experimentId: string, signal?: AbortSignal): Promise<AlertsOverviewDto> {
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/alerts`, signal);
  }

  createAlertRule(experimentId: string, rule: AlertRuleBody, signal?: AbortSignal): Promise<AlertRuleDto> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/alerts`, rule, signal);
  }

  updateAlertRule(experimentId: string, ruleId: string, rule: AlertRuleBody, signal?: AbortSignal): Promise<AlertRuleDto> {
    return this.put(`/experiments/${encodeURIComponent(experimentId)}/alerts/${encodeURIComponent(ruleId)}`, rule, signal);
  }

  async deleteAlertRule(experimentId: string, ruleId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/experiments/${encodeURIComponent(experimentId)}/alerts/${encodeURIComponent(ruleId)}`, signal);
  }

  listAlertEvents(experimentId: string, cursor?: string, signal?: AbortSignal): Promise<AlertEventsPageDto> {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/alerts/events${query}`, signal);
  }

  setBudget(experimentId: string, budget: BudgetBody, signal?: AbortSignal): Promise<BudgetViewDto> {
    return this.put(`/experiments/${encodeURIComponent(experimentId)}/budget`, budget, signal);
  }

  async deleteBudget(experimentId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/experiments/${encodeURIComponent(experimentId)}/budget`, signal);
  }

  listIncidents(organizationId: string, signal?: AbortSignal): Promise<IncidentListDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/incidents`, signal);
  }

  getIncident(organizationId: string, incidentId: string, signal?: AbortSignal): Promise<IncidentDetailDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/incidents/${encodeURIComponent(incidentId)}`, signal);
  }

  createIncident(organizationId: string, body: IncidentBody, signal?: AbortSignal): Promise<IncidentDto> {
    return this.post(`/organizations/${encodeURIComponent(organizationId)}/incidents`, body, signal);
  }

  updateIncident(organizationId: string, incidentId: string, body: IncidentBody, signal?: AbortSignal): Promise<IncidentDto> {
    return this.patch(`/organizations/${encodeURIComponent(organizationId)}/incidents/${encodeURIComponent(incidentId)}`, body, signal);
  }

  getIncidentRecipients(organizationId: string, signal?: AbortSignal): Promise<{ emails: string[] }> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/incidents/recipients`, signal);
  }

  setIncidentRecipients(organizationId: string, emails: string[], signal?: AbortSignal): Promise<{ emails: string[] }> {
    return this.put(`/organizations/${encodeURIComponent(organizationId)}/incidents/recipients`, { emails }, signal);
  }

  listOpenAlerts(signal?: AbortSignal): Promise<OpenAlertsDto> {
    return this.get("/alerts/open", signal);
  }

  listNotifications(signal?: AbortSignal): Promise<NotificationsDto> {
    return this.get("/notifications", signal);
  }

  listPendingConnections(signal?: AbortSignal): Promise<PendingConnectionsResponse> {
    return this.get("/connections/pending", signal);
  }

  async markNotificationsRead(signal?: AbortSignal): Promise<void> {
    await this.post("/notifications/read", {}, signal);
  }

  getModelUsage(experimentId: string, signal?: AbortSignal): Promise<ModelUsageResponse> {
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/model-usage`, signal);
  }

  getModelQuality(experimentId: string, signal?: AbortSignal): Promise<ModelQualityResponse> {
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/model-quality`, signal);
  }

  listModelQualityCandidates(experimentId: string, scope: "in_use" | "all", signal?: AbortSignal): Promise<ModelQualityCandidatesResponse> {
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/model-quality/candidates?scope=${scope}`, signal);
  }

  async decideModelMatch(experimentId: string, modelKey: string, body: ModelMatchBody, signal?: AbortSignal): Promise<void> {
    await this.put(`/experiments/${encodeURIComponent(experimentId)}/model-quality/matches/${encodeURIComponent(modelKey)}`, body, signal);
  }

  async clearModelMatch(experimentId: string, modelKey: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/experiments/${encodeURIComponent(experimentId)}/model-quality/matches/${encodeURIComponent(modelKey)}`, signal);
  }

  getModelQualityPending(signal?: AbortSignal): Promise<ModelQualityPendingResponse> {
    return this.get("/model-quality/pending", signal);
  }

  getRiskPolicy(organizationId: string, signal?: AbortSignal): Promise<RetentionPolicyDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/risk-policy`, signal);
  }

  previewLevelRetention(organizationId: string, level: RetentionLevelDto, days: number, signal?: AbortSignal): Promise<LevelChangePreviewDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/risk-policy/${level}/preview?days=${days}`, signal);
  }

  setLevelRetention(organizationId: string, level: RetentionLevelDto, days: number, confirmLowering: boolean, signal?: AbortSignal): Promise<RetentionPolicyDto> {
    return this.put(`/organizations/${encodeURIComponent(organizationId)}/risk-policy/${level}`, { days, confirmLowering }, signal);
  }

  listAuditLog(organizationId: string, filter: { action?: string; experimentId?: string; from?: string; to?: string; cursor?: string; limit?: number }, signal?: AbortSignal): Promise<AuditPageDto> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) if (value !== undefined && value !== "") params.set(key, String(value));
    const query = params.toString();
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/audit${query ? `?${query}` : ""}`, signal);
  }

  previewAuditExport(organizationId: string, range: { from: string; to: string }, signal?: AbortSignal): Promise<{ rows: number; maxRows: number }> {
    const params = new URLSearchParams({ ...range, dryRun: "1" });
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/audit/export?${params.toString()}`, signal);
  }

  auditExportUrl(organizationId: string, range: { from: string; to: string }): string {
    return `${this.baseUrl}/organizations/${encodeURIComponent(organizationId)}/audit/export?${new URLSearchParams(range).toString()}`;
  }

  exportManifestUrl(organizationId: string, exportId: string): string {
    return `${this.baseUrl}/organizations/${encodeURIComponent(organizationId)}/audit/export/${encodeURIComponent(exportId)}/manifest`;
  }

  async listPartnerships(organizationId: string, signal?: AbortSignal): Promise<PartnershipDto[]> {
    const { items } = await this.get<{ items: PartnershipDto[] }>(`/organizations/${encodeURIComponent(organizationId)}/partnerships`, signal);
    return items;
  }

  createPartnership(organizationId: string, partnerOrganizationId: string, signal?: AbortSignal): Promise<PartnershipDto> {
    return this.post(`/organizations/${encodeURIComponent(organizationId)}/partnerships`, { partnerOrganizationId }, signal);
  }

  async revokePartnership(organizationId: string, partnershipId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/organizations/${encodeURIComponent(organizationId)}/partnerships/${encodeURIComponent(partnershipId)}`, signal);
  }

  grantPartnerAccess(organizationId: string, partnershipId: string, input: { email: string; role: string; experimentId: string | null }, signal?: AbortSignal): Promise<PartnerGrantDto> {
    return this.post(`/organizations/${encodeURIComponent(organizationId)}/partnerships/${encodeURIComponent(partnershipId)}/grants`, input, signal);
  }

  async revokePartnerGrant(organizationId: string, partnershipId: string, grantId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/organizations/${encodeURIComponent(organizationId)}/partnerships/${encodeURIComponent(partnershipId)}/grants/${encodeURIComponent(grantId)}`, signal);
  }

  async listPartnerClients(signal?: AbortSignal): Promise<PartnerClientDto[]> {
    const { items } = await this.get<{ items: PartnerClientDto[] }>("/partner/clients", signal);
    return items;
  }

  previewExport(experimentId: string, request: { kind: string; from: string; to: string }, signal?: AbortSignal): Promise<{ rows: number; maxRows: number }> {
    const params = new URLSearchParams({ kind: request.kind, from: request.from, to: request.to, dryRun: "1" });
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/export?${params.toString()}`, signal);
  }

  exportUrl(experimentId: string, request: { kind: string; from: string; to: string }): string {
    const params = new URLSearchParams({ kind: request.kind, from: request.from, to: request.to });
    return `${this.baseUrl}/experiments/${encodeURIComponent(experimentId)}/export?${params.toString()}`;
  }

  getOrganizationIdentity(organizationId: string, signal?: AbortSignal): Promise<OrganizationIdentityDto> {
    return this.get(`/organizations/${encodeURIComponent(organizationId)}/identity`, signal);
  }

  async setGroupsClaim(organizationId: string, groupsClaim: string, signal?: AbortSignal): Promise<void> {
    await this.patch(`/organizations/${encodeURIComponent(organizationId)}/identity`, { groupsClaim }, signal);
  }

  createExternalMapping(organizationId: string, input: { externalGroup: string; experimentId: string | null; role: string }, signal?: AbortSignal): Promise<ExternalMappingDto> {
    return this.post(`/organizations/${encodeURIComponent(organizationId)}/identity/mappings`, input, signal);
  }

  async deleteExternalMapping(organizationId: string, mappingId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/organizations/${encodeURIComponent(organizationId)}/identity/mappings/${encodeURIComponent(mappingId)}`, signal);
  }

  createScimToken(organizationId: string, signal?: AbortSignal): Promise<ScimTokenDto & { plaintext: string }> {
    return this.post(`/organizations/${encodeURIComponent(organizationId)}/identity/scim-tokens`, {}, signal);
  }

  async revokeScimToken(organizationId: string, tokenId: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/organizations/${encodeURIComponent(organizationId)}/identity/scim-tokens/${encodeURIComponent(tokenId)}`, signal);
  }

  private async remove(path: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, { method: "DELETE", signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw await toApiError(response);
  }

  async listExperiments(signal?: AbortSignal): Promise<ExperimentDto[]> {
    const { items } = await this.get<{ items: ExperimentDto[] }>("/experiments", signal);
    return items;
  }

  createExperiment(organizationId: string, name: string, serviceName: string, profile: { description?: string } = {}, signal?: AbortSignal): Promise<ExperimentDto> {
    return this.post<ExperimentDto>(`/organizations/${encodeURIComponent(organizationId)}/experiments`, { name, serviceName, ...profile }, signal);
  }

  async addExperimentMember(experimentId: string, email: string, role: string, signal?: AbortSignal): Promise<void> {
    await this.post(`/experiments/${encodeURIComponent(experimentId)}/members`, { email, role }, signal);
  }

  listExperimentMembers(experimentId: string, signal?: AbortSignal): Promise<MembersResponseDto> {
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/members`, signal);
  }

  async listApiKeys(experimentId: string, signal?: AbortSignal): Promise<ApiKeyDto[]> {
    const { items } = await this.get<{ items: ApiKeyDto[] }>(`/experiments/${encodeURIComponent(experimentId)}/api-keys`, signal);
    return items;
  }

  createApiKey(experimentId: string, signal?: AbortSignal): Promise<ApiKeyDto & { plaintext: string }> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/api-keys`, {}, signal);
  }

  async listAccessTokens(signal?: AbortSignal): Promise<AccessTokenDto[]> {
    const { items } = await this.get<{ items: AccessTokenDto[] }>("/me/tokens", signal);
    return items;
  }

  createAccessToken(name: string, expiresInDays: number, signal?: AbortSignal): Promise<AccessTokenDto & { plaintext: string }> {
    return this.post("/me/tokens", { name, expiresInDays }, signal);
  }

  async revokeAccessToken(tokenId: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}/me/tokens/${encodeURIComponent(tokenId)}`, {
      method: "DELETE",
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw await toApiError(response);
  }

  async revokeApiKey(experimentId: string, keyId: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}/experiments/${encodeURIComponent(experimentId)}/api-keys/${encodeURIComponent(keyId)}`, {
      method: "DELETE",
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw await toApiError(response);
  }

  async listCustomMetrics(experimentId: string, signal?: AbortSignal): Promise<SavedCustomMetricDto[]> {
    const { items } = await this.get<{ items: SavedCustomMetricDto[] }>(`/experiments/${encodeURIComponent(experimentId)}/custom-metrics`, signal);
    return items;
  }

  createCustomMetric(experimentId: string, name: string, definition: CustomMetricDefinitionDto, signal?: AbortSignal): Promise<SavedCustomMetricDto> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/custom-metrics`, { name, definition }, signal);
  }

  async deleteCustomMetric(experimentId: string, metricId: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(
      `${this.baseUrl}/experiments/${encodeURIComponent(experimentId)}/custom-metrics/${encodeURIComponent(metricId)}`,
      { method: "DELETE", signal, headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw await toApiError(response);
  }

  async listChartCatalog(experimentId: string, signal?: AbortSignal): Promise<ChartCatalogEntryDto[]> {
    const { items } = await this.get<{ items: ChartCatalogEntryDto[] }>(`/experiments/${encodeURIComponent(experimentId)}/chart-catalog`, signal);
    return items;
  }

  async saveChartCatalogEntry(
    experimentId: string,
    entry: { kind: "step" | "attribute"; key: string; displayName: string | null; visibility?: "auto" | "shown" | "hidden" },
    signal?: AbortSignal,
  ): Promise<ChartCatalogEntryDto | null> {
    const { entry: saved } = await this.put<{ entry: ChartCatalogEntryDto | null }>(`/experiments/${encodeURIComponent(experimentId)}/chart-catalog`, entry, signal);
    return saved;
  }

  async deleteChartCatalogEntry(experimentId: string, kind: "step" | "attribute", key: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(
      `${this.baseUrl}/experiments/${encodeURIComponent(experimentId)}/chart-catalog?kind=${encodeURIComponent(kind)}&key=${encodeURIComponent(key)}`,
      { method: "DELETE", signal, headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw await toApiError(response);
  }

  async listScoreConfigs(experimentId: string, includeArchived = false, signal?: AbortSignal): Promise<ScoreConfigDto[]> {
    const { items } = await this.get<{ items: ScoreConfigDto[] }>(`/experiments/${encodeURIComponent(experimentId)}/score-configs?includeArchived=${includeArchived}`, signal);
    return items;
  }

  createScoreConfig(experimentId: string, input: NewScoreConfigInput, signal?: AbortSignal): Promise<ScoreConfigDto> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/score-configs`, input, signal);
  }

  updateScoreConfig(experimentId: string, configId: string, patch: ScoreConfigPatchInput, signal?: AbortSignal): Promise<ScoreConfigDto> {
    return this.patch(`/experiments/${encodeURIComponent(experimentId)}/score-configs/${encodeURIComponent(configId)}`, patch, signal);
  }

  archiveScoreConfig(experimentId: string, configId: string, signal?: AbortSignal): Promise<ScoreConfigDto> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/score-configs/${encodeURIComponent(configId)}/archive`, {}, signal);
  }

  unarchiveScoreConfig(experimentId: string, configId: string, signal?: AbortSignal): Promise<ScoreConfigDto> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/score-configs/${encodeURIComponent(configId)}/unarchive`, {}, signal);
  }

  async listEvaluatorTargets(experimentId: string, signal?: AbortSignal): Promise<EvaluatorTargetDto[]> {
    const { items } = await this.get<{ items: EvaluatorTargetDto[] }>(`/experiments/${encodeURIComponent(experimentId)}/evaluator-targets`, signal);
    return items;
  }

  setEvaluatorTarget(experimentId: string, evaluatorName: string, targetPassRate: number, signal?: AbortSignal): Promise<EvaluatorTargetDto> {
    return this.put(`/experiments/${encodeURIComponent(experimentId)}/evaluator-targets/${encodeURIComponent(evaluatorName)}`, { targetPassRate }, signal);
  }

  async removeEvaluatorTarget(experimentId: string, evaluatorName: string, signal?: AbortSignal): Promise<void> {
    await this.remove(`/experiments/${encodeURIComponent(experimentId)}/evaluator-targets/${encodeURIComponent(evaluatorName)}`, signal);
  }

  async listMetricReports(experimentId: string, signal?: AbortSignal): Promise<MetricReportSummaryDto[]> {
    const { items } = await this.get<{ items: MetricReportSummaryDto[] }>(`/experiments/${encodeURIComponent(experimentId)}/reports`, signal);
    return items;
  }

  createMetricReport(experimentId: string, name: string, signal?: AbortSignal): Promise<MetricReportSummaryDto> {
    return this.post(`/experiments/${encodeURIComponent(experimentId)}/reports`, { name }, signal);
  }

  getMetricReport(experimentId: string, reportId: string, signal?: AbortSignal): Promise<MetricReportDto> {
    return this.get(`/experiments/${encodeURIComponent(experimentId)}/reports/${encodeURIComponent(reportId)}`, signal);
  }

  renameMetricReport(experimentId: string, reportId: string, name: string, signal?: AbortSignal): Promise<MetricReportDto> {
    return this.patch(`/experiments/${encodeURIComponent(experimentId)}/reports/${encodeURIComponent(reportId)}`, { name }, signal);
  }

  async deleteMetricReport(experimentId: string, reportId: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}/experiments/${encodeURIComponent(experimentId)}/reports/${encodeURIComponent(reportId)}`, {
      method: "DELETE",
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw await toApiError(response);
  }

  setMetricReportLayout(experimentId: string, reportId: string, layout: ReportLayout, signal?: AbortSignal): Promise<MetricReportDto> {
    return this.put(`/experiments/${encodeURIComponent(experimentId)}/reports/${encodeURIComponent(reportId)}/layout`, { layout }, signal);
  }

  async sendMetricReportEmail(experimentId: string, reportId: string, toEmails: string[], range: { from: string; to: string }, signal?: AbortSignal): Promise<void> {
    await this.post(`/experiments/${encodeURIComponent(experimentId)}/reports/${encodeURIComponent(reportId)}/send`, { toEmails, ...range }, signal);
  }

  private async get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as T;
  }

  private async post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: "POST",
      signal,
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw await toApiError(response);
    return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
  }

  private async patch<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: "PATCH",
      signal,
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as T;
  }

  private async put<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: "PUT",
      signal,
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as T;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const problem = (await response.json()) as { title?: string; detail?: string; errors?: Record<string, string> };
    return new ApiError(response.status, problem.title ?? response.statusText, problem.detail, problem.errors);
  } catch {
    return new ApiError(response.status, response.statusText || "Error", undefined);
  }
}
