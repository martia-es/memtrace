/** Dobles del registro de prompts (ADR-067). */
import type { ApprovalRequestDto, ApprovalRuleDto, ApprovalRulesResponse, PromptApprovalsResponse, PromptDetailDto, PromptEvidenceResponse, PromptFailuresResponse, PromptGateDto, PromptGraphResponse, PromptMapDto, PromptPlaygroundResponse, PromptPolicyDto, PromptSummaryDto, PromptTagEventDto, PromptVersionDto, VersionEvidenceDto } from "@contract";
import type { ApprovalScope, NewPromptInput, OpenApprovalInput, PromptApi } from "@/application/prompt-api";

export function promptVersion(version: number, content: string, extra: Partial<PromptVersionDto> = {}): PromptVersionDto {
  return { version, status: "published", origin: null, publishedAt: "2026-10-08T10:00:00.000Z", source: null, includes: [], content, variables: [], contentHash: `h${version}`, parentVersion: version > 1 ? version - 1 : null, message: "", createdBy: "u1", createdAt: "2026-10-08T10:00:00.000Z", ...extra };
}

export function promptDetail(overrides: Partial<PromptDetailDto> = {}): PromptDetailDto {
  return {
    prompt: { id: "p1", organizationId: "org-1", kind: "prompt", name: "weather-system", description: "System prompt of the weather assistant", archivedAt: null, createdBy: "u1", createdAt: "2026-10-08T10:00:00.000Z", updatedAt: "2026-10-08T10:00:00.000Z", experimentIds: ["exp-1"] },
    versions: [promptVersion(2, "Eres breve.\nResponde en español.", { message: "shorter" }), promptVersion(1, "Eres un asistente del tiempo para {{ciudad}}.\nResponde en español.", { variables: ["ciudad"], message: "first draft" })],
    tags: [{ tag: "dev", version: 2, updatedBy: "u1", updatedAt: "2026-10-08T10:05:00.000Z" }],
    events: [{ id: "e1", tag: "dev", fromVersion: null, toVersion: 2, changedBy: "u1", reason: "ready to test", createdAt: "2026-10-08T10:05:00.000Z", gateVerdict: "not_gated", gateBypassed: false, bypassReason: null }],
    usage: [],
    environmentKeys: ["dev", "pre", "pro"],
    gatedEnvironments: ["pre", "pro"],
    policy: null,
    includes: [],
    usedBy: [],
    people: {},
    approvals: { publish: false, promote: [] },
    ...overrides,
  };
}

export function approvalRequest(extra: Partial<ApprovalRequestDto> = {}): ApprovalRequestDto {
  return {
    id: "r1", promptId: "p1", promptName: "weather-system", action: "promote", version: 2, tag: "pro", note: "go live", bypassReason: null, requestedBy: "u-req",
    status: "pending", executionError: null, createdAt: "2026-10-09T10:00:00.000Z", expiresAt: "2026-10-16T10:00:00.000Z", decidedAt: null, executedAt: null,
    extraApprovers: [], decisions: [],
    rule: { action: "promote", stage: "pro", requirements: [{ role: "technical", min: 1 }, { role: "business", min: 1 }], approvers: [] },
    evaluation: { outcome: "pending", roles: [{ role: "technical", need: 1, have: 0 }, { role: "business", need: 1, have: 0 }], missingApprovers: [], rejectedBy: null, reason: "Waiting for 1 more from \"technical\" and 1 more from \"business\"" },
    people: { "u-req": "Zoe" },
    ...extra,
  };
}

export function versionEvidence(version: number, extra: Partial<VersionEvidenceDto> = {}): VersionEvidenceDto {
  return {
    version, traces: 120, conversations: 60, errorTraces: 12, errorRate: 0.1, errorMargin: 0.05, days: [], latencyMs: { p50: 800, p95: 2400 }, inputTokens: 120_000, outputTokens: 12_000,
    costUsd: 1.2, costPerTraceUsd: 0.01, costComplete: true, feedback: { up: 8, down: 2, ratedTraces: 10, satisfaction: 80 }, evaluators: [], errorCauses: [],
    firstSeen: "2026-10-08T08:00:00.000Z", lastSeen: "2026-10-08T10:00:00.000Z", ...extra,
  };
}

export function policy(extra: Partial<PromptPolicyDto> = {}): PromptPolicyDto {
  return { datasetId: "ds1", requiredRuns: 1, updatedBy: "u1", updatedAt: "2026-10-08T09:00:00.000Z", ...extra };
}

export function gateResult(extra: Partial<PromptGateDto> = {}): PromptGateDto {
  return { allowed: true, verdict: "allowed", tag: "pro", version: 1, requiredRuns: 1, reason: "The evaluation of v1 passes.", runs: [], ...extra };
}

export function promptSummary(name: string, extra: Partial<PromptSummaryDto> = {}): PromptSummaryDto {
  return { ...promptDetail().prompt, id: `id-${name}`, name, description: "", latestVersion: 1, tags: {}, ...extra };
}

/** Puerto de prompts en memoria: guarda las llamadas para que las pruebas las comprueben. */
export class FakePromptApi implements PromptApi {
  calls: Array<{ method: string; args: unknown[] }> = [];
  list: PromptSummaryDto[] = [];
  detail: PromptDetailDto = promptDetail();
  /** detalle de otros prompts por id (p. ej. los fragmentos que enseña el selector); si no está, `detail` */
  details: Record<string, PromptDetailDto> = {};
  gate: PromptGateDto = gateResult();
  moveError: Error | null = null;
  /** Lo que contesta el agente a cada versión: por defecto, aplicado y con un texto que dice de qué versión es. */
  playground: (version: number, message: string) => PromptPlaygroundResponse | Error = (version, message) => ({
    reply: `Answer of v${version} to "${message}"`, sessionId: null, traceId: "c".repeat(32), latencyMs: 420, version, applied: true,
  });
  evidence: PromptEvidenceResponse = { range: { from: "2026-10-01T00:00:00.000Z", to: "2026-10-08T00:00:00.000Z" }, versions: [] };

  private record(method: string, ...args: unknown[]) {
    this.calls.push({ method, args });
  }

  // ---- aprobaciones (ADR-076) ----
  approvals: PromptApprovalsResponse = { requests: [], rules: [], approvers: [{ userId: "u-ana", name: "Ana", roles: ["technical"], email: "ana@x.io", image: "https://x.io/ana.png" }, { userId: "u-cris", name: "Cris", roles: ["business"], email: "cris@x.io", image: null }] };
  inbox: ApprovalRequestDto[] = [];
  rules: ApprovalRulesResponse = { rules: [], options: { roles: ["business", "technical"], environments: ["dev", "pre", "pro"], candidates: [{ userId: "u-ana", email: "ana@x.io", name: "Ana", roles: ["technical"] }], publishRoles: ["technical"] } };
  /** si no es null, lo que contesta `openApproval` cuando falla */
  approvalError: Error | null = null;
  async getApprovals(promptId: string) {
    this.record("getApprovals", promptId);
    return this.approvals;
  }
  async openApproval(promptId: string, input: OpenApprovalInput) {
    this.record("openApproval", promptId, input);
    if (this.approvalError) throw this.approvalError;
    return approvalRequest({ promptId, action: input.action, version: input.version, tag: input.tag ?? "", note: input.note ?? "" });
  }
  async decideApproval(requestId: string, decision: "approve" | "reject", comment: string) {
    this.record("decideApproval", requestId, decision, comment);
    return approvalRequest({ id: requestId, status: decision === "reject" ? "rejected" : "pending" });
  }
  async executeApproval(requestId: string) {
    this.record("executeApproval", requestId);
    return approvalRequest({ id: requestId, status: "executed" });
  }
  async cancelApproval(requestId: string) {
    this.record("cancelApproval", requestId);
    return approvalRequest({ id: requestId, status: "cancelled" });
  }
  async addApprover(requestId: string, approverId: string) {
    this.record("addApprover", requestId, approverId);
    return approvalRequest({ id: requestId, extraApprovers: [approverId] });
  }
  async approvalInbox(organizationId: string, experimentId: string | null) {
    this.record("approvalInbox", organizationId, experimentId);
    return this.inbox;
  }
  async getApprovalRules(scope: ApprovalScope) {
    this.record("getApprovalRules", scope);
    return this.rules;
  }
  async setApprovalRule(scope: ApprovalScope, rule: Pick<ApprovalRuleDto, "action" | "stage" | "requirements" | "approvers">) {
    this.record("setApprovalRule", scope, rule);
    this.rules = { ...this.rules, rules: [...this.rules.rules.filter((r) => !(r.action === rule.action && r.stage === rule.stage)), rule] };
    return rule;
  }
  async deleteApprovalRule(scope: ApprovalScope, action: "publish" | "promote", stage: string) {
    this.record("deleteApprovalRule", scope, action, stage);
    this.rules = { ...this.rules, rules: this.rules.rules.filter((r) => !(r.action === action && r.stage === stage)) };
  }
  async setApprovalExemption(experimentId: string, action: "publish" | "promote", stage: string, exempt: boolean) {
    this.record("setApprovalExemption", experimentId, action, stage, exempt);
    const others = (this.rules.exemptions ?? []).filter((x) => !(x.action === action && x.stage === stage));
    this.rules = { ...this.rules, exemptions: exempt ? [...others, { action, stage }] : others };
  }
  async listForAgent(experimentId: string, includeArchived: boolean) {
    this.record("listForAgent", experimentId, includeArchived);
    return this.list;
  }
  async create(experimentId: string, input: NewPromptInput) {
    this.record("create", experimentId, input);
    return this.detail;
  }
  async get(promptId: string) {
    this.record("get", promptId);
    return this.details[promptId] ?? this.detail;
  }
  async update(promptId: string, patch: { description?: string; archived?: boolean; experimentIds?: string[] }) {
    this.record("update", promptId, patch);
    return this.detail;
  }
  async saveVersion(promptId: string, input: { content: string; message: string; parentVersion?: number | null; draft?: boolean; origin?: { traceIds: string[]; cause: string | null; rationale: string } | null }) {
    this.record("saveVersion", promptId, input);
    const saved = promptVersion(3, input.content, {
      message: input.message, parentVersion: input.parentVersion ?? null,
      ...(input.draft ? { status: "draft" as const, publishedAt: null, origin: input.origin ? { kind: "fix" as const, ...input.origin } : null } : {}),
    });
    // como la API: la próxima lectura del prompt ya la incluye
    this.detail = { ...this.detail, versions: [saved, ...this.detail.versions.filter((v) => v.version !== saved.version)] };
    return saved;
  }
  rebuilt = { created: [] as Array<{ promptId: string; name: string; version: number }>, skipped: [] as Array<{ promptId: string; name: string; reason: string }> };
  async rebuild(promptId: string) {
    this.record("rebuild", promptId);
    return promptVersion(4, "rebuilt", { status: "draft", publishedAt: null, message: "Rebuilt with the current fragments" });
  }
  async rebuildDependents(promptId: string) {
    this.record("rebuildDependents", promptId);
    return this.rebuilt;
  }
  async publishDraft(promptId: string, version: number) {
    this.record("publishDraft", promptId, version);
    return promptVersion(version, "published now");
  }
  async discardDraft(promptId: string, version: number) {
    this.record("discardDraft", promptId, version);
  }
  async getEvidence(experimentId: string, promptId: string, range: { from: Date; to: Date }) {
    this.record("getEvidence", experimentId, promptId, range);
    return this.evidence;
  }
  failures: PromptFailuresResponse = { items: [], scanned: 0, counts: { error: 0, low_score: 0, human_low: 0, user_dislike: 0 } };
  async getFailures(experimentId: string, promptId: string, range: { from: Date; to: Date }) {
    this.record("getFailures", experimentId, promptId, range);
    return this.failures;
  }
  async moveTag(promptId: string, tag: string, version: number | null, reason: string, bypassReason: string | null = null): Promise<PromptTagEventDto> {
    this.record("moveTag", promptId, tag, version, reason, bypassReason);
    if (this.moveError) throw this.moveError;
    return { id: "e2", tag, fromVersion: null, toVersion: version, changedBy: "u1", reason, createdAt: "2026-10-08T11:00:00.000Z", gateVerdict: "allowed", gateBypassed: bypassReason !== null, bypassReason };
  }
  async runPlayground(experimentId: string, promptId: string, input: { deploymentId: string; version: number; message: string; history?: string[] }) {
    this.record("runPlayground", experimentId, promptId, input);
    const result = this.playground(input.version, input.message);
    if (result instanceof Error) throw result;
    return result;
  }
  async previewGate(promptId: string, tag: string, version: number) {
    this.record("previewGate", promptId, tag, version);
    return { ...this.gate, tag, version };
  }
  graphResult: PromptGraphResponse = { nodes: [], edges: [] };
  async graph(experimentId: string) {
    this.record("graph", experimentId);
    return this.graphResult;
  }
  mapResult = { agents: [], dataset: null, includes: [], usedBy: [], impact: null } as PromptMapDto;
  async map(promptId: string, move?: { tag: string; version: number }) {
    this.record("map", promptId, move);
    return this.mapResult;
  }
  async setPolicy(promptId: string, input: { datasetId: string; requiredRuns: number }) {
    this.record("setPolicy", promptId, input);
    return policy(input);
  }
  async deletePolicy(promptId: string) {
    this.record("deletePolicy", promptId);
  }
}
