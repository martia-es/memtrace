import { ATTRIBUTE_PREFIX, BOARD_MAX_COLUMNS, BOARD_OTHER, BOARD_PAGE_SIZE, type BoardCardRecord, type BoardColumnRecord } from "@/domain/board";
import type { BoardQuery } from "@/domain/metrics";
import type { ConnectionSpans } from "@/domain/assistant-registry";
import { NO_SIGNAL_MS, type SandboxSort, type SandboxState } from "@/domain/sandbox";
import type { ClickHouseClient } from "@clickhouse/client";
import { DEDUPED_READS } from "./client";
import { RepositoryUnavailableError } from "@/application/errors";
import type { ConversationListQuery, MemPatterns, RevisionSummary, SandboxListQuery,
  SandboxPage, SpanListQuery, TraceListQuery, TraceRepository, TraceSpans } from "@/application/ports/trace-repository";
import type { ErrorGroupsResult } from "@/domain/error-categories";
import type { ConversationMetric, ConversationMetricFilter, ConversationSort, FilterOperator, SearchScope } from "@/domain/conversation-filter";
import type { ConversationCursor, ConversationSummary, ConversationUsage } from "@/domain/conversation";
import type { SandboxEvent, SandboxSummary } from "@/domain/sandbox";
import type { ArenaModel, ModelMatch } from "@/domain/model-quality";
import type { TokenUsage } from "@/domain/model-savings";
import type { ModelPricing } from "@/domain/pricing";
import { previewOf, type SpanCursor, type SpanRecord } from "@/domain/span-row";
import { GUARDRAIL_MESSAGE_STEP, guardrailTurn, type ChatSpanRecord } from "@/domain/transcript";
import { ID_LIKE_VALUE_PATTERN } from "@/domain/attribute-classification";
import { ValidationError } from "@/domain/errors";
import { isAttributeMetric, type AttributeKeyCount, type AttributeValueCount, type CustomMetricQuery, CustomMetricResult, MetricsOverview, MetricsQuery, ServiceUsage, StepKindCount } from "@/domain/metrics";
import type { Span, StatusCode } from "@/domain/span";
import { MAX_RANGE_MS, type TimeRange } from "@/domain/time-range";
import type { PromptRef, Page, TraceStats, TraceSummary } from "@/domain/trace";
import type { TenantScope } from "@/domain/tenant";
import type { UsageTotals } from "@/application/ports/usage-repository";
import { closedHours, dimSql, HOUR_MS, OVERVIEW_COLUMNS, planOverview, type OverviewDim, type OverviewPlan } from "./overview-sql";
import { QueryLimiter } from "./query-limiter";
import { TENANT_SQL, tenantParams, tenantSqlFor } from "./tenant-sql";

/** Los hijos de un span raíz pueden empezar después de que el rango termine: ventana de agregación. */
export const TRACE_WINDOW_MS = 24 * 60 * 60 * 1000;

export const ERROR = "'STATUS_CODE_ERROR'";
/** Con más tramos que calcular en vivo que estos (totales muy atrasados), sale más a cuenta calcularlo todo sobre los spans. */
const MAX_LIVE_INTERVALS = 50;
// Columnas propias de cada span (migración 022): leerlas no obliga a abrir el mapa `SpanAttributes`, que lleva los prompts.
export const OP = "Operation";
/** Tokens y coste de un grupo de llamadas al modelo. `costUsd` se fijó al insertar; `unpricedTokens`, los que no tienen precio. */
export const COST = "sum(CostUsd) AS costUsd, sumIf(InputTokens + OutputTokens, CostUsd IS NULL) AS unpricedTokens";
/** Lo que la consulta de la lista lee de una conversación; `*At` es el instante del span (0 si no hay). */
export interface ConversationTextRows {
  chatInput: string; chatInputAt: number;
  agentInput: string; agentInputAt: number;
  blockedInput: string; blockedInputAt: number;
  chatOutput: string; chatOutputAt: number;
  blockedOutput: string; blockedOutputAt: number;
}

/**
 * Primera entrada = la más antigua entre el LLM (chat, y si está vacío invoke_agent) y los turnos frenados por un guardarraíl;
 * última salida = la más reciente entre el LLM y esos turnos. Los turnos frenados se leen igual que en el detalle.
 */
export function pickConversationText(r: ConversationTextRows): { firstInput: string | null; lastOutput: string | null } {
  const blocked = guardrailTurn(r.blockedInput || null, r.blockedOutput || null);
  const llmInput = r.chatInput ? { raw: r.chatInput, at: r.chatInputAt } : r.agentInput ? { raw: r.agentInput, at: r.agentInputAt } : null;
  const blockedInput = blocked.inputMessages ? { raw: blocked.inputMessages, at: r.blockedInputAt } : null;
  const inputs = [llmInput, blockedInput].filter((c): c is { raw: string; at: number } => c !== null);
  const first = inputs.sort((a, b) => a.at - b.at)[0];
  const llmOutput = r.chatOutput ? { raw: r.chatOutput, at: r.chatOutputAt } : null;
  const blockedOutput = blocked.outputMessages ? { raw: blocked.outputMessages, at: r.blockedOutputAt } : null;
  const outputs = [llmOutput, blockedOutput].filter((c): c is { raw: string; at: number } => c !== null);
  const last = outputs.sort((a, b) => b.at - a.at)[0];
  return { firstInput: first?.raw ?? null, lastOutput: last?.raw ?? null };
}

export const costOrNull = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
/** Turno que no llegó al modelo y que el agente dejó escrito en un span propio. */
const BLOCKED_TURN = `SpanAttributes['memtrace.step_type'] = '${GUARDRAIL_MESSAGE_STEP}'`;
export const attr = (key: string) => `SpanAttributes['${key}']`;
// Lo que el harness reporta de un sandbox (migración 025): el evento de ciclo de vida y si se rechazó el comando
const EVENT = attr("weldon.sandbox.event");
const DENIED = `${attr("weldon.sandbox.denied")} = 'true'`;
const SANDBOX_COLUMNS = `anyIf(Harness, Harness != '') AS harness,
  anyIf(${attr("weldon.task.id")}, ${attr("weldon.task.id")} != '') AS taskId,
  anyIf(ConversationId, ConversationId != '') AS conversationId,
  min(toUnixTimestamp64Micro(Timestamp)) AS firstUs, max(toUnixTimestamp64Micro(Timestamp)) AS lastUs,
  argMaxIf(${EVENT}, Timestamp, ${EVENT} != '') AS lastEvent,
  uniqExactIf(SpanId, ${OP} = 'execute_tool') AS commands, uniqExactIf(SpanId, ${DENIED}) AS denied,
  argMaxIf(${attr("weldon.sandbox.network")}, Timestamp, ${attr("weldon.sandbox.network")} != '') AS network,
  anyIf(${attr("container.image.name")}, ${attr("container.image.name")} != '') AS image`;
const SANDBOX_ORDER: Record<SandboxSort, string> = {
  recent: "lastUs DESC, id DESC",
  commands: "commands DESC, lastUs DESC, id DESC",
  denied: "denied DESC, lastUs DESC, id DESC",
};
const asSandboxEvent = (value: unknown): SandboxEvent | null => (value === "created" || value === "started" || value === "stopped" || value === "kept" ? value : null);
const toSandboxSummary = (r: Record<string, unknown>): SandboxSummary => ({
  id: String(r.id),
  harness: r.harness ? String(r.harness) : null,
  taskId: r.taskId ? String(r.taskId) : null,
  conversationId: r.conversationId ? String(r.conversationId) : null,
  firstSeenUs: num(r.firstUs),
  lastSignalUs: num(r.lastUs),
  lastEvent: asSandboxEvent(r.lastEvent),
  commands: num(r.commands),
  denied: num(r.denied),
  network: r.network ? String(r.network) : null,
  image: r.image ? String(r.image) : null,
});
const CONTENT_KEYS = ["gen_ai.input.messages", "gen_ai.output.messages", "gen_ai.tool.call.arguments", "gen_ai.tool.call.result", "memtrace.input", "memtrace.output"];
/** el parámetro `{text}` aparece (sin distinguir mayúsculas) en la entrada o salida capturadas del span */
const CONTENT_MATCH = `(${CONTENT_KEYS.map((k) => `positionCaseInsensitiveUTF8(${attr(k)}, {text:String}) > 0`).join(" OR ")})`;
const INPUT_KEYS = ["gen_ai.input.messages", "gen_ai.tool.call.arguments", "memtrace.input"];
const OUTPUT_KEYS = ["gen_ai.output.messages", "gen_ai.tool.call.result", "memtrace.output"];
const matchAny = (keys: string[]) => `(${keys.map((k) => `positionCaseInsensitiveUTF8(${attr(k)}, {text:String}) > 0`).join(" OR ")})`;
/** Condición de búsqueda de texto según el ámbito elegido (entrada, salida, errores o cualquier contenido). */
export function textMatch(scope: SearchScope | undefined): string {
  if (scope === "input") return matchAny(INPUT_KEYS);
  if (scope === "output") return matchAny(OUTPUT_KEYS);
  if (scope === "error") return `(StatusCode = ${ERROR} AND positionCaseInsensitiveUTF8(StatusMessage, {text:String}) > 0)`;
  return CONTENT_MATCH;
}
/** Cifras por conversación con las que se filtra y ordena el listado (se agregan sobre todos sus spans). */
const METRIC_SQL: Record<ConversationMetric, string> = {
  turns: "toFloat64(uniqExactIf(TraceId, ParentSpanId = ''))",
  latency: "toFloat64(sumIf(Duration, ParentSpanId = '')) / 1e6",
  tokens: `toFloat64(sumIf(TotalTokens, ${OP} = 'chat'))`,
  cost: "toFloat64(ifNull(sum(CostUsd), 0))",
  errors: `toFloat64(countIf(ParentSpanId = '' AND StatusCode = ${ERROR}))`,
};
const OPERATOR_SQL: Record<FilterOperator, string> = { eq: "=", neq: "!=", gt: ">", gte: ">=", lt: "<", lte: "<=" };
/** Tipo de paso: el declarado por el SDK o, si falta, el que se deduce de la operación GenAI. */
export const KIND = `multiIf(StepType != '', StepType, ${OP} = 'chat', 'llm', ${OP} = 'execute_tool', 'tool', 'unknown')`;
/** Nombre de la tool: el atributo GenAI o, si falta, el nombre del span. */
const TOOL_NAME = `if(ToolName != '', ToolName, SpanName)`;
/** Primer atributo de contenido presente, acotado al máximo que guarda el SDK (16 KB). */
const firstOf = (keys: string[]) => `substring(multiIf(${keys.map((k) => `${attr(k)} != '', ${attr(k)}`).join(", ")}, ''), 1, 16384)`;

type Row = Record<string, unknown>;
type Params = Record<string, string | number | string[]>;

export const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
export const nsToMs = (value: unknown): number => num(value) / 1e6;

function toStatus(code: unknown): StatusCode {
  if (code === "STATUS_CODE_OK") return "ok";
  if (code === "STATUS_CODE_ERROR") return "error";
  return "unset";
}

/** Implementación del puerto sobre la tabla `otel_traces` (ADR-003). Todas las consultas van parametrizadas. */
/** `groupUniqArray((PromptName, PromptVersion))` llega como pares [nombre, versión]; la versión más alta primero. */
function promptRefs(raw: unknown): PromptRef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((pair) => ({ name: String((pair as unknown[])[0]), version: Number((pair as unknown[])[1]) }))
    .filter((p) => p.name !== "")
    .sort((a, b) => a.name.localeCompare(b.name) || b.version - a.version);
}

const toBoardCard = (r: Row): BoardCardRecord => ({
  id: String(r.cardId),
  traceId: r.cardTrace ? String(r.cardTrace) : null,
  conversationId: r.cardConv ? String(r.cardConv) : null,
  name: String(r.cardName),
  service: String(r.cardService),
  startTimeUs: num(r.startUs),
  durationMs: nsToMs(r.durationNs),
  status: String(r.cardStatus),
  model: r.cardModel ? String(r.cardModel) : null,
  userId: r.cardUser ? String(r.cardUser) : null,
  totalTokens: num(r.tokens),
  costUsd: costOrNull(r.cost),
  inputRaw: r.inputRaw ? String(r.inputRaw) : null,
  chat: Boolean(r.isChat),
});

export class ClickHouseTraceRepository implements TraceRepository {
  private readonly spans: string;
  private readonly traceIndex: string;
  private readonly overviewHours: string;
  private readonly dirtyHours: string;
  private readonly conversationRange: string;
  private readonly pricing: string;
  private readonly quality: string;
  private readonly matches: string;

  private readonly limiter: QueryLimiter;

  constructor(
    private readonly client: ClickHouseClient,
    database = "memtrace",
    maxConcurrentQueries = 3,
  ) {
    this.limiter = new QueryLimiter(maxConcurrentQueries);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) throw new Error(`Invalid database name: ${database}`);
    this.spans = `${database}.otel_traces`;
    this.traceIndex = `${database}.otel_traces_trace_id_ts`;
    this.conversationRange = `${database}.conversation_time_range`;
    this.overviewHours = `${database}.overview_hours`;
    this.dirtyHours = `${database}.overview_dirty_hours`;
    this.pricing = `${database}.model_pricing`;
    this.quality = `${database}.model_quality`;
    this.matches = `${database}.model_quality_match`;
  }

  /** Catálogo de precios vigente (ADR-025): `FINAL` fuerza la deduplicación de `ReplacingMergeTree` en la lectura. */
  async getModelPricing(): Promise<ModelPricing[]> {
    const rows = await this.rows<{ ModelId: string; Provider: string; InputPricePerToken: number; OutputPricePerToken: number; Source: string; updatedAtMs: number }>(
      `SELECT ModelId, Provider, InputPricePerToken, OutputPricePerToken, Source, toUnixTimestamp64Milli(UpdatedAt) AS updatedAtMs
       FROM ${this.pricing} FINAL ORDER BY ModelId`,
      {},
    );
    return rows.map((r) => ({
      modelId: r.ModelId,
      provider: r.Provider,
      inputPricePerToken: num(r.InputPricePerToken),
      outputPricePerToken: num(r.OutputPricePerToken),
      source: r.Source,
      updatedAtMs: num(r.updatedAtMs),
    }));
  }

  /** Puntuaciones de Arena vigentes (ADR-025, ampliación): catálogo global y público, como el de precios. */
  async getModelMatches(): Promise<ModelMatch[]> {
    const rows = await this.rows<{ ModelKey: string; ExactName: string; CandidateNames: string[] }>(`SELECT ModelKey, ExactName, CandidateNames FROM ${this.matches} FINAL`, {});
    return rows.map((r) => ({ modelKey: r.ModelKey, exactName: r.ExactName, candidateNames: r.CandidateNames }));
  }

  async getModelQuality(): Promise<ArenaModel[]> {
    const rows = await this.rows<{ ModelName: string; Organization: string; License: string; Rating: number; RatingLower: number; RatingUpper: number; VoteCount: number; Rank: number; publishedAtMs: number; updatedAtMs: number }>(
      `SELECT ModelName, Organization, License, Rating, RatingLower, RatingUpper, VoteCount, Rank,
              toUnixTimestamp64Milli(PublishedAt) AS publishedAtMs, toUnixTimestamp64Milli(UpdatedAt) AS updatedAtMs
       FROM ${this.quality} FINAL WHERE Source = 'arena' AND Arena = 'text' ORDER BY ModelName`,
      {},
    );
    return rows.map((r) => ({
      modelName: r.ModelName,
      organization: r.Organization,
      license: r.License,
      rating: num(r.Rating),
      ratingLower: num(r.RatingLower),
      ratingUpper: num(r.RatingUpper),
      voteCount: num(r.VoteCount),
      rank: num(r.Rank),
      publishedAtMs: num(r.publishedAtMs),
      updatedAtMs: num(r.updatedAtMs),
    }));
  }

  /** Modelos con llamadas en el rango, **solo** de los experimentos dados. Sirve para saber cuáles de los del catálogo usa de verdad el agente. */
  async listModelsInUse(scopes: TenantScope[], { fromMs, toMs }: TimeRange): Promise<string[]> {
    if (scopes.length === 0) return [];
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);
    const rows = await this.rows<{ model: string }>(
      `SELECT DISTINCT RequestModel AS model FROM ${this.spans}
       WHERE ${clause} AND ExperimentId IN {experimentIds:Array(String)} AND RequestModel != '' ORDER BY model LIMIT 500`,
      { ...params, experimentIds: scopes.map((s) => tenantParams(s).tenantExperiment) },
    );
    return rows.map((r) => String(r.model));
  }

  async getModelUsage(scopes: TenantScope[], { fromMs, toMs }: TimeRange): Promise<TokenUsage[]> {
    if (scopes.length === 0) return [];
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);
    const rows = await this.rows(
      `SELECT RequestModel AS model, sum(InputTokens) AS inputTokens, sum(OutputTokens) AS outputTokens, sum(CostUsd) AS costUsd
       FROM ${this.spans} WHERE ${clause} AND ExperimentId IN {experimentIds:Array(String)} AND ${OP} = 'chat' AND RequestModel != ''
       GROUP BY model ORDER BY model LIMIT 500`,
      { ...params, experimentIds: scopes.map((s) => tenantParams(s).tenantExperiment) },
    );
    return rows.map((r) => ({ model: String(r.model), inputTokens: num(r.inputTokens), outputTokens: num(r.outputTokens), costUsd: costOrNull(r.costUsd) }));
  }

  /** `memtrace.step_type` distintos vistos en el rango, con conteo (ADR-027). */
  async getStepKinds(query: TimeRange & { scope: TenantScope }): Promise<StepKindCount[]> {
    const { clause, params } = ClickHouseTraceRepository.range(query.fromMs, query.toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const p: Params = { ...params, ...tenantParams(query.scope) };
    const rows = await this.rows<{ stepType: string; count: number }>(
      `SELECT ${KIND} AS stepType, count() AS count FROM ${this.spans} WHERE ${clause}${svc} GROUP BY stepType ORDER BY count DESC LIMIT 200`,
      p,
    );
    return rows.map((r) => ({ stepType: r.stepType, count: num(r.count) }));
  }

  async latestSpanMs(scope: TenantScope, sinceMs: number): Promise<number | null> {
    const { clause, params } = ClickHouseTraceRepository.range(sinceMs, sinceMs + 3_600_000 * 2);
    const rows = await this.rows<{ ms: string | number }>(
      `SELECT toUnixTimestamp64Milli(max(Timestamp)) AS ms, count() AS n FROM ${this.spans} WHERE ${clause} AND ${TENANT_SQL}`,
      { ...params, ...tenantParams(scope) },
    );
    const ms = num(rows[0]?.ms ?? 0);
    return ms > 0 ? ms : null;
  }

  /** Valores distintos de un atributo, acotados a los step types dados (ADR-027): alimenta filtro/agrupación dinámicos. */
  async getAttributeValues(query: TimeRange & { scope: TenantScope; stepTypes: string[]; attribute: string }): Promise<AttributeValueCount[]> {
    const { clause, params } = ClickHouseTraceRepository.range(query.fromMs, query.toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const p: Params = {
      ...params,
      attribute: query.attribute,
      stepTypes: query.stepTypes,
      ...tenantParams(query.scope),
    };
    const rows = await this.rows<{ value: string; count: number }>(
      `SELECT SpanAttributes[{attribute:String}] AS value, count() AS count FROM ${this.spans}
       WHERE ${clause}${svc} AND ${KIND} IN {stepTypes:Array(String)} AND SpanAttributes[{attribute:String}] != ''
       GROUP BY value ORDER BY count DESC LIMIT 200`,
      p,
    );
    return rows.map((r) => ({ value: r.value, count: num(r.count) }));
  }

  /** Claves de `SpanAttributes` vistas en los step types dados, para los selectores de "group by"/"filter by" (ADR-030). */
  async getAttributeKeys(query: TimeRange & { scope: TenantScope; stepTypes: string[] }): Promise<AttributeKeyCount[]> {
    const { clause, params } = ClickHouseTraceRepository.range(query.fromMs, query.toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const p: Params = { ...params, stepTypes: query.stepTypes, ...tenantParams(query.scope) };
    // además de contar cada clave se miden sus valores (cuántos hay, cuántos distintos, cuántos son números, cuánto miden y cuántos
    // parecen un id) para clasificarla (ADR-078). `uniqIf` es aproximado a propósito: para clasificar basta y no pesa lo que `uniqExact`
    const rows = await this.rows<{ key: string; count: number; nonEmpty: number; distinct: number; numericCount: number; avgLength: number; idLikeCount: number }>(
      `SELECT key,
              count() AS count,
              countIf(value != '') AS nonEmpty,
              uniqIf(value, value != '') AS distinct,
              countIf(value != '' AND isFinite(toFloat64OrNull(value))) AS numericCount,
              avgIf(length(value), value != '') AS avgLength,
              countIf(match(value, '${ID_LIKE_VALUE_PATTERN}')) AS idLikeCount
         FROM ${this.spans} ARRAY JOIN mapKeys(SpanAttributes) AS key, mapValues(SpanAttributes) AS value
        WHERE ${clause}${svc} AND ${KIND} IN {stepTypes:Array(String)}
        GROUP BY key ORDER BY count DESC LIMIT 200`,
      p,
    );
    return rows.map((r) => ({
      key: r.key,
      count: num(r.count),
      nonEmpty: num(r.nonEmpty),
      distinct: num(r.distinct),
      numericCount: num(r.numericCount),
      avgLength: num(r.avgLength),
      idLikeCount: num(r.idLikeCount),
    }));
  }

  /**
   * Calcula un gráfico custom (ADR-027/030). `metric`/`chartType` son un enum cerrado elegido por el
   * servidor; `filters`/`groupByAttribute` son siempre parámetros ligados, nunca concatenados al SQL.
   */
  async listErrorGroups({ fromMs, toMs, scope, stored }: TimeRange & { scope: TenantScope; stored?: boolean }): Promise<ErrorGroupsResult> {
    if (stored) {
      const plan = await this.overviewPlan({ fromMs, toMs, scope });
      if (plan) return this.storedErrorGroups(scope, plan);
    }
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const p: Params = { ...params, ...tenantParams(scope) };
    const base = `FROM ${this.spans} WHERE ${clause}${svc}`;
    const failed = `${base} AND StatusCode = ${ERROR}`;
    // solo el fallo más profundo: un span cuyo hijo también falla es una propagación del mismo error
    const leaf = `${failed} AND (TraceId, SpanId) NOT IN (SELECT TraceId, ParentSpanId ${failed} AND ParentSpanId != '')`;
    const exceptionAttr = (key: string) => `arrayElement(arrayMap(a -> a['${key}'], \`Events.Attributes\`), indexOf(\`Events.Name\`, 'exception'))`;

    const [groups, failedTotals, totals] = await Promise.all([
      this.rows(
        `SELECT ${KIND} AS kind, multiIf(ToolName != '', ToolName, RequestModel != '', RequestModel, SpanName) AS errName,
                substring(StatusMessage, 1, 300) AS message, ${exceptionAttr("exception.type")} AS exceptionType, substring(${exceptionAttr("exception.message")}, 1, 300) AS exceptionMessage,
                count() AS occurrences, uniqExact(TraceId) AS traces, uniqExactIf(ConversationId, ConversationId != '') AS conversations,
                toUnixTimestamp64Milli(min(Timestamp)) AS firstMs, toUnixTimestamp64Milli(max(Timestamp)) AS lastMs
         ${leaf} GROUP BY kind, errName, message, exceptionType, exceptionMessage ORDER BY occurrences DESC LIMIT 500`,
        p,
      ),
      this.rows(`SELECT uniqExact(TraceId) AS traces, uniqExactIf(ConversationId, ConversationId != '') AS conversations ${failed}`, p),
      this.rows(`SELECT uniqExact(TraceId) AS traces, uniqExactIf(ConversationId, ConversationId != '') AS conversations ${base}`, p),
    ]);
    return ClickHouseTraceRepository.errorGroupsOf(groups, failedTotals, totals);
  }

  private static errorGroupsOf(groups: Row[], failedTotals: Row[], totals: Row[]): ErrorGroupsResult {
    return {
      groups: groups.map((r) => ({
        kind: String(r.kind),
        name: String(r.errName),
        message: String(r.message),
        exceptionType: String(r.exceptionType ?? ""),
        exceptionMessage: String(r.exceptionMessage ?? ""),
        occurrences: num(r.occurrences),
        traces: num(r.traces),
        conversations: num(r.conversations),
        firstSeenMs: num(r.firstMs),
        lastSeenMs: num(r.lastMs),
      })),
      tracesWithErrors: num(failedTotals[0]?.traces),
      conversationsWithErrors: num(failedTotals[0]?.conversations),
      totalTraces: num(totals[0]?.traces),
      totalConversations: num(totals[0]?.conversations),
    };
  }

  /** Qué horas se leen guardadas y qué queda por calcular en vivo (ADR-106). `null`: mejor calcularlo todo sobre los spans. */
  private async overviewPlan({ fromMs, toMs, scope }: TimeRange & { scope: TenantScope }): Promise<OverviewPlan | null> {
    const nowMs = Date.now();
    const { firstHourMs, endHourMs } = closedHours(fromMs, toMs, nowMs);
    if (endHourMs <= firstHourMs) return null;
    const dirty = await this.rows(
      `SELECT toUnixTimestamp(d.Hour) AS hour
       FROM (SELECT Hour, max(MarkedAt) AS marked FROM ${this.dirtyHours} WHERE ${TENANT_SQL} AND Hour >= toDateTime({firstS:UInt32}) AND Hour < toDateTime({endS:UInt32}) GROUP BY Hour) AS d
       LEFT JOIN (SELECT Hour, max(ComputedAt) AS computed FROM ${this.overviewHours} WHERE ${TENANT_SQL} AND Dim = 'total' GROUP BY Hour) AS c USING (Hour)
       WHERE d.marked >= c.computed`,
      { ...tenantParams(scope), firstS: firstHourMs / 1000, endS: endHourMs / 1000 },
    );
    const plan = planOverview(fromMs, toMs, nowMs, dirty.map((r) => num(r.hour) * 1000));
    return plan.live.length > MAX_LIVE_INTERVALS ? null : plan;
  }

  /** Filas de un desglose: las horas guardadas más las calculadas en vivo, listas para fundir con `-Merge`. */
  private overviewSource(dim: OverviewDim, scope: TenantScope, plan: OverviewPlan) {
    const params: Params = { ...tenantParams(scope), firstS: plan.firstHourMs / 1000, endS: plan.endHourMs / 1000 };
    const dirty = plan.dirtyHoursMs.length ? ` AND toUnixTimestamp(Hour) NOT IN (${plan.dirtyHoursMs.map((h) => h / 1000).join(", ")})` : "";
    const hours = `${TENANT_SQL} AND Hour >= toDateTime({firstS:UInt32}) AND Hour < toDateTime({endS:UInt32})`;
    let sql = `SELECT ${OVERVIEW_COLUMNS} FROM ${this.overviewHours}
      WHERE ${hours}${dirty} AND Dim = '${dim}' AND (Hour, ComputedAt) IN (SELECT Hour, max(ComputedAt) FROM ${this.overviewHours} WHERE ${hours} AND Dim = 'total' GROUP BY Hour)`;
    if (plan.live.length > 0) {
      const ranges = (extraMs: number, prefix: string) =>
        `${TENANT_SQL} AND (${plan.live
          .map((interval, i) => {
            params[`${prefix}From${i}`] = interval.fromMs;
            params[`${prefix}To${i}`] = interval.toMs + extraMs;
            return `(Timestamp >= fromUnixTimestamp64Milli({${prefix}From${i}:Int64}) AND Timestamp < fromUnixTimestamp64Milli({${prefix}To${i}:Int64}))`;
          })
          .join(" OR ")})`;
      sql += ` UNION ALL ${dimSql(dim, {
        spans: this.spans,
        where: ranges(0, "live"),
        childWhere: dim === "error" ? ranges(HOUR_MS, "child") : "",
        computedAt: "now64(3)",
      })}`;
    }
    return { from: `FROM (${sql})`, params };
  }

  private async storedOverview(q: MetricsQuery, plan: OverviewPlan): Promise<MetricsOverview> {
    const read = (dim: OverviewDim, select: string, tail = "") => {
      const source = this.overviewSource(dim, q.scope, plan);
      return this.rows(`SELECT ${select} ${source.from} ${tail}`, { ...source.params, bucket: q.bucketSeconds });
    };
    const latency = "quantilesIfMerge(0.5, 0.95, 0.99)(Latency)";
    const [totals, series, models, tools] = await Promise.all([
      read(
        "total",
        `sum(N) AS traces, sum(Errs) AS errorTraces, ${latency} AS q, sum(SpanN) AS spans, uniqExactIfMerge(ConvSet) AS conversations,
         sum(InTok) AS inputTokens, sum(OutTok) AS outputTokens, sum(TotTok) AS totalTokens, sum(Cost) AS costUsd`,
      ),
      read(
        "total",
        `intDiv(toUnixTimestamp(Hour), {bucket:UInt32}) * {bucket:UInt32} AS bucket, sum(N) AS traces, sum(Errs) AS errorTraces,
         ${latency}[2] AS p95, sum(TotTok) AS tokens`,
        "GROUP BY bucket HAVING sum(SpanN) > 0 ORDER BY bucket",
      ),
      read("model", `Key[1] AS model, sum(N) AS calls, sum(InTok) AS inputTokens, sum(OutTok) AS outputTokens, sum(Cost) AS costUsd, ${latency}[2] AS p95`, "GROUP BY model ORDER BY calls DESC LIMIT 50"),
      read("tool", `Key[1] AS tool, sum(N) AS calls, sum(Errs) AS errors, ${latency}[2] AS p95, anyIf(Mcp, Mcp != '') AS mcpServer`, "GROUP BY tool ORDER BY calls DESC LIMIT 50"),
    ]);
    return ClickHouseTraceRepository.overviewOf(q, { totals, spanTotals: totals, series, tokenSeries: series, models, tools });
  }

  private async storedErrorGroups(scope: TenantScope, plan: OverviewPlan): Promise<ErrorGroupsResult> {
    const read = (dim: OverviewDim, select: string, tail = "") => {
      const source = this.overviewSource(dim, scope, plan);
      return this.rows(`SELECT ${select} ${source.from} ${tail}`, source.params);
    };
    const [groups, totals] = await Promise.all([
      read(
        "error",
        `Key[1] AS kind, Key[2] AS errName, Key[3] AS message, Key[4] AS exceptionType, Key[5] AS exceptionMessage, sum(N) AS occurrences,
         uniqExactIfMerge(TraceSet) AS traces, uniqExactIfMerge(ConvSet) AS conversations, min(FirstMs) AS firstMs, max(LastMs) AS lastMs`,
        "GROUP BY Key ORDER BY occurrences DESC LIMIT 500",
      ),
      read(
        "total",
        `uniqExactIfMerge(TraceSet) AS traces, uniqExactIfMerge(ConvSet) AS conversations,
         uniqExactIfMerge(FailedTraceSet) AS failedTraces, uniqExactIfMerge(FailedConvSet) AS failedConversations`,
      ),
    ]);
    const failed = totals.map((r) => ({ traces: r.failedTraces, conversations: r.failedConversations }));
    return ClickHouseTraceRepository.errorGroupsOf(groups, failed, totals);
  }

  async getCustomMetric(q: CustomMetricQuery): Promise<CustomMetricResult> {
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const p: Params = { ...params, stepTypes: q.stepTypes, ...tenantParams(q.scope) };

    const filterClauses = q.filters.map((f, i) => {
      p[`filterAttr${i}`] = f.attribute;
      p[`filterVals${i}`] = f.values;
      return ` AND SpanAttributes[{filterAttr${i}:String}] IN {filterVals${i}:Array(String)}`;
    });

    // métricas sobre un atributo numérico (ADR-078, fase 3): el atributo va siempre como parámetro ligado, y solo cuentan los spans cuyo
    // valor es un número finito (un texto, `nan` o `inf` no suman ni promedian)
    let numericWhere = "";
    let metricExpr: string;
    if (isAttributeMetric(q.metric)) {
      if (!q.metricAttribute) throw new ValidationError("Invalid metric", { metricAttribute: "Pick the number to measure" });
      p.metricAttr = q.metricAttribute;
      const value = "toFloat64OrNull(SpanAttributes[{metricAttr:String}])";
      numericWhere = ` AND isFinite(${value})`;
      metricExpr = { sum_attribute: `sum(${value})`, avg_attribute: `avg(${value})`, min_attribute: `min(${value})`, max_attribute: `max(${value})` }[q.metric];
    } else {
      metricExpr =
        q.metric === "avg_duration"
          ? "avg(Duration) / 1e6"
          : q.metric === "p50_duration"
            ? "quantile(0.5)(Duration) / 1e6"
            : q.metric === "p95_duration"
              ? "quantile(0.95)(Duration) / 1e6"
              : q.metric === "error_rate"
                ? `countIf(StatusCode = ${ERROR}) / count()`
                : "count()";
    }

    let labelExpr = KIND;
    let extraWhere = "";
    if (q.groupByAttribute) {
      p.groupBy = q.groupByAttribute;
      labelExpr = "SpanAttributes[{groupBy:String}]";
      extraWhere = " AND SpanAttributes[{groupBy:String}] != ''";
    }

    const where = `WHERE ${clause}${svc} AND ${KIND} IN {stepTypes:Array(String)}${filterClauses.join("")}${extraWhere}${numericWhere}`;

    if (q.chartType === "line" || q.chartType === "area") {
      p.bucket = q.bucketSeconds ?? 3600;
      const rows = await this.rows<{ bucket: number; label: string; value: number }>(
        `SELECT intDiv(toUnixTimestamp(Timestamp), {bucket:UInt32}) * {bucket:UInt32} AS bucket, ${labelExpr} AS label, ${metricExpr} AS value
         FROM ${this.spans} ${where} GROUP BY bucket, label ORDER BY bucket, label`,
        p,
      );
      const byBucket = new Map<number, { label: string; value: number }[]>();
      for (const r of rows) {
        const bucketMs = num(r.bucket) * 1000;
        const list = byBucket.get(bucketMs) ?? [];
        list.push({ label: r.label, value: num(r.value) });
        byBucket.set(bucketMs, list);
      }
      const timeseries = [...byBucket.entries()]
        .map(([bucketStartMs, points]) => ({ bucketStartMs, points }))
        .sort((a, b) => a.bucketStartMs - b.bucketStartMs);
      return { points: [], timeseries };
    }

    const rows = await this.rows<{ label: string; value: number }>(
      `SELECT ${labelExpr} AS label, ${metricExpr} AS value FROM ${this.spans} ${where} GROUP BY label ORDER BY value DESC LIMIT 50`,
      p,
    );
    return { points: rows.map((r) => ({ label: r.label, value: num(r.value) })), timeseries: [] };
  }

  /**
   * Tablero de tarjetas (backlog F12): una fila por conversación, paso o sandbox con la columna a la que pertenece. Primero se
   * cuentan las columnas y después se traen las tarjetas más recientes de cada una; las que no caben se juntan en "otros".
   */
  async getBoard(q: BoardQuery): Promise<BoardColumnRecord[]> {
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const p: Params = { ...params, ...tenantParams(q.scope) };
    const { source, columnBy } = q.board;
    const filters = q.filters.map((f, i) => {
      p[`filterAttr${i}`] = f.attribute;
      p[`filterVals${i}`] = f.values;
      return `SpanAttributes[{filterAttr${i}:String}] IN {filterVals${i}:Array(String)}`;
    });
    const attribute = columnBy.startsWith(ATTRIBUTE_PREFIX) ? "SpanAttributes[{boardAttr:String}]" : null;
    if (attribute) p.boardAttr = columnBy.slice(ATTRIBUTE_PREFIX.length);
    const input = firstOf(["gen_ai.input.messages", "gen_ai.tool.call.arguments", "memtrace.input"]);
    const chat = `${OP} = 'chat'`;
    const where = [TENANT_SQL, clause];

    let inner: string;
    if (source === "spans") {
      if (q.stepTypes.length) {
        where.push(`${KIND} IN {stepTypes:Array(String)}`);
        p.stepTypes = q.stepTypes;
      }
      where.push(...filters);
      const column = attribute ?? { status: `if(StatusCode = ${ERROR}, 'error', 'ok')`, model: "RequestModel", user: "UserId", service: "ServiceName" }[columnBy as "status"];
      inner = `SELECT SpanId AS cardId, TraceId AS cardTrace, ConversationId AS cardConv, SpanName AS cardName, ServiceName AS cardService,
          toUnixTimestamp64Micro(Timestamp) AS startUs, Duration AS durationNs, if(StatusCode = ${ERROR}, 'error', 'ok') AS cardStatus,
          RequestModel AS cardModel, UserId AS cardUser, if(${chat}, TotalTokens, 0) AS tokens, CostUsd AS cost, ${input} AS inputRaw,
          ${chat} AS isChat, ${column} AS col
        FROM ${this.spans} WHERE ${where.join(" AND ")}`;
    } else {
      const sandbox = source === "sandboxes";
      const key = sandbox ? "SandboxId" : "ConversationId";
      where.push(`${key} != ''`);
      const having = filters.length ? `HAVING countIf(${filters.join(" AND ")}) > 0` : "";
      const status = `if(countIf(StatusCode = ${ERROR}) > 0, 'error', 'ok')`;
      if (sandbox) p.staleUs = (Date.now() - NO_SIGNAL_MS) * 1000;
      const column = attribute
        ? `anyIf(${attribute}, ${attribute} != '')`
        : {
            // en un sandbox "estado" es si sigue vivo, igual que en su pantalla
            status: sandbox ? `multiIf(argMaxIf(${EVENT}, Timestamp, ${EVENT} != '') = 'stopped', 'stopped', max(toUnixTimestamp64Micro(Timestamp)) < {staleUs:Int64}, 'no_signal', 'running')` : status,
            model: "anyIf(RequestModel, RequestModel != '')",
            user: "anyIf(UserId, UserId != '')",
            service: "any(ServiceName)",
          }[columnBy as "status"];
      inner = `SELECT ${key} AS cardId, '' AS cardTrace, ${sandbox ? "anyIf(ConversationId, ConversationId != '')" : "ConversationId"} AS cardConv, '' AS cardName,
          any(ServiceName) AS cardService, max(toUnixTimestamp64Micro(Timestamp)) AS startUs, sumIf(Duration, ParentSpanId = '') AS durationNs,
          ${status} AS cardStatus, anyIf(RequestModel, RequestModel != '') AS cardModel, anyIf(UserId, UserId != '') AS cardUser,
          sumIf(TotalTokens, ${chat}) AS tokens, sumIf(CostUsd, ${chat}) AS cost, argMinIf(${input}, Timestamp, ${input} != '') AS inputRaw,
          1 AS isChat, ${column} AS col
        FROM ${this.spans} WHERE ${where.join(" AND ")} GROUP BY ${key} ${having}`;
    }

    const totals = (await this.rows(`SELECT col, count() AS total FROM (${inner}) GROUP BY col ORDER BY total DESC, col`, p)).map((r) => ({
      value: String(r.col),
      total: num(r.total),
    }));
    if (!totals.length) return [];
    const kept = totals.length > BOARD_MAX_COLUMNS ? totals.slice(0, BOARD_MAX_COLUMNS - 1) : totals;
    const rest = totals.slice(kept.length);
    const columns = rest.length ? [...kept, { value: BOARD_OTHER, total: rest.reduce((sum, c) => sum + c.total, 0) }] : kept;

    const bucketed = `SELECT *, if(col IN {kept:Array(String)}, col, {other:String}) AS bucket FROM (${inner})`;
    const cardParams: Params = { ...p, kept: kept.map((c) => c.value), other: BOARD_OTHER, size: BOARD_PAGE_SIZE };
    const rows =
      q.column === undefined
        ? await this.rows(`SELECT * FROM (${bucketed}) ORDER BY startUs DESC, cardId DESC LIMIT {size:UInt32} BY bucket`, cardParams)
        : await this.rows(`SELECT * FROM (${bucketed}) WHERE bucket = {column:String} ORDER BY startUs DESC, cardId DESC LIMIT {size:UInt32} OFFSET {offset:UInt32}`, {
            ...cardParams,
            column: q.column,
            offset: q.offset ?? 0,
          });

    return columns
      .filter((c) => q.column === undefined || c.value === q.column)
      .map((c) => ({ ...c, cards: rows.filter((r) => String(r.bucket) === c.value).map(toBoardCard) }));
  }

  private async rows<T = Row>(query: string, params: Params): Promise<T[]> {
    try {
      return await this.limiter.run(async () => {
        const result = await this.client.query({ query, query_params: params, format: "JSONEachRow", clickhouse_settings: DEDUPED_READS });
        return await result.json<T>();
      });
    } catch (error) {
      console.error("[memtrace-api] ClickHouse query failed:", error);
      throw new RepositoryUnavailableError(error);
    }
  }

  private static range(fromMs: number, toMs: number) {
    return {
      clause: "Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toMs:Int64})",
      params: { fromMs, toMs } as Params,
    };
  }

  /**
   * Recorta el rango de búsqueda a las fechas de esas conversaciones: el almacén está ordenado por hora y sin esto habría que
   * recorrerlo entero. Si alguna no está en la tabla de fechas, se busca en todo el rango pedido.
   */
  private async conversationWindow(scope: TenantScope, ids: string[], fromMs: number, toMs: number): Promise<{ fromMs: number; toMs: number }> {
    const [bounds] = await this.rows(
      `SELECT uniqExact(ConversationId) AS found, toUnixTimestamp64Milli(min(Start)) AS startMs, toUnixTimestamp64Milli(max(End)) AS endMs
       FROM ${this.conversationRange} WHERE ${TENANT_SQL} AND ConversationId IN {ids:Array(String)}`,
      { ...tenantParams(scope), ids },
    );
    if (!bounds || num(bounds.found) < new Set(ids).size) return { fromMs, toMs };
    // el fin es exclusivo y los milisegundos se truncan: +1 para no perder el último span
    return { fromMs: Math.max(fromMs, num(bounds.startMs)), toMs: Math.min(toMs, num(bounds.endMs) + 1) };
  }

  private async conversationRangeSql(scope: TenantScope, ids: string[], toMs: number) {
    const window = await this.conversationWindow(scope, ids, toMs - MAX_RANGE_MS, toMs + TRACE_WINDOW_MS);
    return ClickHouseTraceRepository.range(window.fromMs, window.toMs);
  }

  async ping(): Promise<void> {
    try {
      const result = await this.client.ping();
      if (!result.success) throw result.error;
    } catch (error) {
      throw new RepositoryUnavailableError(error);
    }
  }

  async listRevisions({ fromMs, toMs, scope }: TimeRange & { scope: TenantScope }): Promise<RevisionSummary[]> {
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const rows = await this.rows(
      `SELECT Revision, uniqExact(TraceId) AS traces, toUnixTimestamp64Milli(max(Timestamp)) AS lastMs
       FROM ${this.spans} WHERE ParentSpanId = '' AND Revision != '' AND ${clause}${svc}
       GROUP BY Revision ORDER BY lastMs DESC LIMIT 50`,
      { ...params, ...tenantParams(scope) },
    );
    return rows.map((r) => ({ revision: String(r.Revision), traces: num(r.traces), lastSeenMs: num(r.lastMs) }));
  }

  async listSandboxes(q: SandboxListQuery): Promise<SandboxPage> {
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const base = { ...params, ...tenantParams(q.scope) };
    const where = `SandboxId != '' AND ${TENANT_SQL} AND ${clause}`;
    const harness = q.harness ? " AND Harness = {harness:String}" : "";
    const matches = [
      ...(q.search ? ["(positionCaseInsensitiveUTF8(id, {search:String}) > 0 OR positionCaseInsensitiveUTF8(taskId, {search:String}) > 0)"] : []),
      ...(q.denied ? ["denied > 0"] : []),
    ];
    // el estado se calcula igual que en `sandboxState`, para filtrar, contar y paginar en la base
    const grouped = `SELECT *, multiIf(lastEvent = 'stopped', 'stopped', lastUs < {staleUs:Int64}, 'no_signal', 'running') AS state
      FROM (SELECT SandboxId AS id, ${SANDBOX_COLUMNS} FROM ${this.spans} WHERE ${where}${harness} GROUP BY SandboxId)
      ${matches.length ? `WHERE ${matches.join(" AND ")}` : ""}`;
    const filtered = {
      ...base, staleUs: (q.nowMs - NO_SIGNAL_MS) * 1000,
      ...(q.harness ? { harness: q.harness } : {}), ...(q.search ? { search: q.search } : {}),
    };
    const [rows, states, harnesses] = await Promise.all([
      this.rows(
        `SELECT * FROM (${grouped}) ${q.state ? "WHERE state = {state:String}" : ""}
         ORDER BY ${SANDBOX_ORDER[q.sort]} LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
        { ...filtered, ...(q.state ? { state: q.state } : {}), limit: q.limit, offset: q.offset },
      ),
      this.rows(`SELECT state, count() AS total FROM (${grouped}) GROUP BY state`, filtered),
      this.rows(`SELECT DISTINCT Harness AS harness FROM ${this.spans} WHERE ${where} AND Harness != '' ORDER BY harness`, base),
    ]);
    const counts = { all: 0, running: 0, stopped: 0, no_signal: 0 };
    for (const r of states) {
      counts[r.state as SandboxState] = num(r.total);
      counts.all += num(r.total);
    }
    return { items: rows.map(toSandboxSummary), counts, harnesses: harnesses.map((r) => String(r.harness)) };
  }

  async getSandbox(scope: TenantScope, id: string, range: TimeRange, limit: number) {
    const { clause, params } = ClickHouseTraceRepository.range(range.fromMs, range.toMs);
    const base = { ...params, ...tenantParams(scope), id };
    const [found] = await this.rows(
      `SELECT SandboxId AS id, ${SANDBOX_COLUMNS} FROM ${this.spans} WHERE SandboxId = {id:String} AND ${TENANT_SQL} AND ${clause} GROUP BY SandboxId`,
      base,
    );
    if (!found) return null;
    const rows = await this.rows(
      `SELECT SpanId, TraceId, ConversationId, toUnixTimestamp64Micro(Timestamp) AS us, SpanName, ${EVENT} AS event, ${OP} AS op, ${TOOL_NAME} AS tool,
              ${DENIED} AS denied, StatusCode = ${ERROR} AS failed, substring(${attr("gen_ai.tool.call.arguments")}, 1, 1000) AS detail,
              substring(${attr("gen_ai.tool.call.result")}, 1, 2000) AS result, Duration / 1e6 AS durationMs, ${attr("process.exit.code")} AS exitCode
       FROM ${this.spans} WHERE SandboxId = {id:String} AND ${TENANT_SQL} AND ${clause}
       ORDER BY Timestamp ASC LIMIT {limit:UInt32}`,
      { ...base, limit: limit + 1 },
    );
    return {
      summary: toSandboxSummary(found),
      truncated: rows.length > limit,
      activity: rows.slice(0, limit).map((r) => ({
        spanId: String(r.SpanId),
        traceId: String(r.TraceId),
        conversationId: r.ConversationId ? String(r.ConversationId) : null,
        timeUs: num(r.us),
        name: String(r.SpanName),
        event: asSandboxEvent(r.event),
        tool: r.op === "execute_tool" ? String(r.tool) : null,
        denied: Boolean(num(r.denied)),
        failed: Boolean(num(r.failed)),
        detail: r.detail ? String(r.detail) : null,
        result: r.result ? String(r.result) : null,
        durationMs: num(r.durationMs),
        exitCode: r.exitCode !== "" && r.exitCode !== undefined && r.exitCode !== null ? num(r.exitCode) : null,
      })),
    };
  }

  /** Nombres de servicio con datos en el rango, **solo** de los experimentos dados (los que la persona puede leer). */
  async listServices({ fromMs, toMs }: TimeRange, scopes: TenantScope[]): Promise<string[]> {
    if (scopes.length === 0) return [];
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);
    const rows = await this.rows<{ ServiceName: string }>(
      `SELECT DISTINCT ServiceName FROM ${this.spans} WHERE ${clause} AND ExperimentId IN {experimentIds:Array(String)} ORDER BY ServiceName LIMIT 1000`,
      { ...params, experimentIds: scopes.map((s) => tenantParams(s).tenantExperiment) },
    );
    return rows.map((r) => r.ServiceName);
  }

  /** Una sola consulta agrupada por experimento: evita N consultas al comparar coste entre varios experimentos. */
  async getUsageByServices(scopes: TenantScope[], { fromMs, toMs }: TimeRange): Promise<ServiceUsage[]> {
    if (scopes.length === 0) return [];
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);
    const rows = await this.rows(
      `SELECT ExperimentId, ServiceName, countIf(ParentSpanId = '') AS traces,
              sumIf(InputTokens, ${OP} = 'chat') AS inputTokens,
              sumIf(OutputTokens, ${OP} = 'chat') AS outputTokens,
              sumIf(TotalTokens, ${OP} = 'chat') AS totalTokens
       FROM ${this.spans} WHERE ${clause} AND ExperimentId IN {experimentIds:Array(String)}
       GROUP BY ExperimentId, ServiceName`,
      { ...params, experimentIds: scopes.map((s) => tenantParams(s).tenantExperiment) },
    );
    return rows.map((r) => ({
      experimentId: String(r.ExperimentId),
      serviceName: String(r.ServiceName),
      traces: num(r.traces),
      inputTokens: num(r.inputTokens),
      outputTokens: num(r.outputTokens),
      totalTokens: num(r.totalTokens),
    }));
  }

  async listSpans(q: SpanListQuery): Promise<Page<SpanRecord, SpanCursor>> {
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const where = [clause];
    const p: Params = { ...params, limit: q.limit + 1 };

    where.push(TENANT_SQL);
    Object.assign(p, tenantParams(q.scope));
    if (q.kind) {
      where.push(`${KIND} = {kind:String}`);
      p.kind = q.kind;
    }
    if (q.model) {
      where.push(`RequestModel = {model:String}`);
      p.model = q.model;
    }
    if (q.status) {
      where.push("StatusCode = {statusCode:String}");
      p.statusCode = q.status === "ok" ? "STATUS_CODE_OK" : "STATUS_CODE_ERROR";
    }
    if (q.conversationId) {
      where.push("ConversationId = {conversationId:String}");
      p.conversationId = q.conversationId;
    }
    if (q.text) {
      where.push(CONTENT_MATCH);
      p.text = q.text;
    }
    if (q.revision) {
      where.push("startsWith(Revision, {revision:String})");
      p.revision = q.revision.toLowerCase();
    }
    if (q.promptName) {
      where.push("PromptName = {promptName:String}");
      p.promptName = q.promptName;
      if (q.promptVersion) {
        where.push("PromptVersion = {promptVersion:UInt32}");
        p.promptVersion = q.promptVersion;
      }
    }
    if (q.cursor) {
      where.push("(toUnixTimestamp64Micro(Timestamp), SpanId) < ({cursorUs:Int64}, {cursorSpanId:String})");
      p.cursorUs = q.cursor.startTimeUs;
      p.cursorSpanId = q.cursor.spanId;
    }

    const rows = await this.rows(
      `SELECT SpanId, TraceId, ParentSpanId, ConversationId, SpanName, ServiceName, toUnixTimestamp64Micro(Timestamp) AS startUs,
              Duration, StatusCode, ${KIND} AS kind, RequestModel AS model, ${OP} = 'chat' AS isChat,
              if(${OP} = 'chat', TotalTokens, 0) AS tokens,
              if(${OP} = 'chat', InputTokens, 0) AS inputTokens,
              if(${OP} = 'chat', OutputTokens, 0) AS outputTokens,
              CostUsd AS costUsd,
              ${firstOf(["gen_ai.input.messages", "gen_ai.tool.call.arguments", "memtrace.input"])} AS inputRaw,
              ${firstOf(["gen_ai.output.messages", "gen_ai.tool.call.result", "memtrace.output"])} AS outputRaw
       FROM ${this.spans} WHERE ${where.join(" AND ")}
       ORDER BY startUs DESC, SpanId DESC LIMIT {limit:UInt32}`,
      p,
    );

    const page = rows.slice(0, q.limit);
    const items: SpanRecord[] = page.map((r) => ({
      spanId: String(r.SpanId),
      traceId: String(r.TraceId),
      parentSpanId: r.ParentSpanId ? String(r.ParentSpanId) : null,
      conversationId: r.ConversationId ? String(r.ConversationId) : null,
      name: String(r.SpanName),
      kind: String(r.kind),
      serviceName: String(r.ServiceName),
      startTimeUs: num(r.startUs),
      durationMs: nsToMs(r.Duration),
      status: toStatus(r.StatusCode),
      model: r.model ? String(r.model) : null,
      totalTokens: r.isChat ? num(r.tokens) : null,
      inputTokens: r.isChat ? num(r.inputTokens) : null,
      outputTokens: r.isChat ? num(r.outputTokens) : null,
      costUsd: r.isChat ? costOrNull(r.costUsd) : null,
      inputRaw: r.inputRaw ? String(r.inputRaw) : null,
      outputRaw: r.outputRaw ? String(r.outputRaw) : null,
      chat: Boolean(r.isChat),
    }));
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > q.limit && last ? { startTimeUs: last.startTimeUs, spanId: last.spanId } : null };
  }

  async listTraces(q: TraceListQuery): Promise<Page<TraceSummary>> {
    const window = q.conversationId ? await this.conversationWindow(q.scope, [q.conversationId], q.fromMs, q.toMs) : q;
    const { clause, params } = ClickHouseTraceRepository.range(window.fromMs, window.toMs);
    const where = ["ParentSpanId = ''", clause];
    const p: Params = { ...params, limit: q.limit + 1 };

    where.push(TENANT_SQL);
    Object.assign(p, tenantParams(q.scope));
    if (q.status) {
      where.push("StatusCode = {statusCode:String}");
      p.statusCode = q.status === "ok" ? "STATUS_CODE_OK" : "STATUS_CODE_ERROR";
    }
    if (q.minDurationMs !== undefined) {
      where.push("Duration >= {minDurationNs:UInt64}");
      p.minDurationNs = Math.round(q.minDurationMs * 1e6);
    }
    if (q.hasErrors) {
      where.push(
        `TraceId IN (SELECT TraceId FROM ${this.spans} WHERE ${TENANT_SQL} AND StatusCode = ${ERROR} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`,
      );
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    if (q.text) {
      where.push(`TraceId IN (SELECT TraceId FROM ${this.spans} WHERE ${TENANT_SQL} AND ${CONTENT_MATCH} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`);
      p.text = q.text;
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    if (q.conversationId) {
      where.push("ConversationId = {conversationId:String}");
      p.conversationId = q.conversationId;
    }
    if (q.revision) {
      // el commit completo o un prefijo (el SHA corto que muestra el dashboard)
      where.push("startsWith(Revision, {revision:String})");
      p.revision = q.revision.toLowerCase();
    }
    if (q.promptName) {
      // el prompt lo marca el span que lo usa (normalmente una llamada al modelo), no la raíz: se busca en toda la traza
      const version = q.promptVersion ? " AND PromptVersion = {promptVersion:UInt32}" : "";
      where.push(`TraceId IN (SELECT TraceId FROM ${this.spans} WHERE ${TENANT_SQL} AND PromptName = {promptName:String}${version} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`);
      p.promptName = q.promptName;
      if (q.promptVersion) p.promptVersion = q.promptVersion;
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    const dir = q.order === "asc" ? "ASC" : "DESC";
    if (q.cursor) {
      where.push(`(toUnixTimestamp64Micro(Timestamp), TraceId) ${dir === "ASC" ? ">" : "<"} ({cursorUs:Int64}, {cursorTraceId:String})`);
      p.cursorUs = q.cursor.startTimeUs;
      p.cursorTraceId = q.cursor.traceId;
    }

    const roots = await this.rows(
      `SELECT TraceId, SpanName, ServiceName, ConversationId, Revision, toUnixTimestamp64Micro(Timestamp) AS startUs, Duration, StatusCode, StatusMessage
       FROM ${this.spans} WHERE ${where.join(" AND ")}
       ORDER BY startUs ${dir}, TraceId ${dir} LIMIT {limit:UInt32}`,
      p,
    );

    const hasMore = roots.length > q.limit;
    const page = roots.slice(0, q.limit);
    const aggregates = await this.aggregatesFor(q.scope, page);

    const items: TraceSummary[] = page.map((r) => {
      const agg = aggregates.get(String(r.TraceId));
      const status = toStatus(r.StatusCode);
      // Si la traza falló y lo último con salida es una herramienta, el agente nunca llegó a responder:
      // el resultado de la herramienta no es la respuesta, así que se muestra el error en su lugar.
      const noAnswer = status === "error" && agg?.outputTool === true;
      return {
        traceId: String(r.TraceId),
        rootSpanName: String(r.SpanName),
        serviceName: String(r.ServiceName),
        startTimeUs: num(r.startUs),
        durationMs: nsToMs(r.Duration),
        status,
        spanCount: agg?.spanCount ?? 1,
        errorCount: agg?.errorCount ?? 0,
        totalTokens: agg?.totalTokens ?? 0,
        input: agg ? previewOf(agg.inputRaw, "input", agg.inputChat) : null,
        output: agg && !noAnswer ? previewOf(agg.outputRaw, "output", agg.outputChat) : null,
        error: status === "error" && r.StatusMessage ? previewOf(String(r.StatusMessage), "output", false) : null,
        conversationId: r.ConversationId ? String(r.ConversationId) : null,
        revision: r.Revision ? String(r.Revision) : null,
        prompts: agg?.prompts ?? [],
      };
    });

    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? { startTimeUs: last.startTimeUs, traceId: last.traceId } : null };
  }

  /** Agregados por traza para una página, acotados en tiempo para podar particiones diarias. */
  private async aggregatesFor(scope: TenantScope, roots: Row[]) {
    const result = new Map<string, { spanCount: number; errorCount: number; totalTokens: number; inputRaw: string | null; inputChat: boolean; outputRaw: string | null; outputChat: boolean; outputTool: boolean; prompts: PromptRef[] }>();
    if (roots.length === 0) return result;

    const startsMs = roots.map((r) => num(r.startUs) / 1000);
    const fromMs = Math.floor(Math.min(...startsMs));
    const toMs = Math.ceil(Math.max(...startsMs)) + TRACE_WINDOW_MS;
    const { clause, params } = ClickHouseTraceRepository.range(fromMs, toMs);

    // Entrada = la del primer span que la tiene; salida = la del último en terminar.
    // `invoke_agent` (Pydantic AI) guarda en gen_ai.input.messages solo el último mensaje enviado, que puede ser la respuesta de una herramienta y no el del usuario: su entrada sale del primer `chat`.
    const inputExpr = `multiIf(${BLOCKED_TURN}, JSONExtractString(SpanAttributes['memtrace.input'], 'message'), ${OP} = 'invoke_agent', ${firstOf(["memtrace.input"])}, ${firstOf(["memtrace.input", "gen_ai.input.messages", "gen_ai.tool.call.arguments"])})`;
    const outputExpr = firstOf(["memtrace.output", "gen_ai.output.messages", "gen_ai.tool.call.result"]);
    const rows = await this.rows(
      `SELECT TraceId, uniqExact(SpanId) AS spanCount, uniqExactIf(SpanId, StatusCode = ${ERROR}) AS errorCount,
              sumIf(TotalTokens, ${OP} = 'chat') AS totalTokens,
              argMinIf(${inputExpr}, Timestamp, ${inputExpr} != '') AS inputRaw,
              argMinIf(${OP} = 'chat', Timestamp, ${inputExpr} != '') AS inputChat,
              argMaxIf(${outputExpr}, Timestamp + toIntervalNanosecond(Duration), ${outputExpr} != '') AS outputRaw,
              argMaxIf(${OP} = 'chat', Timestamp + toIntervalNanosecond(Duration), ${outputExpr} != '') AS outputChat,
              argMaxIf(${OP} = 'execute_tool', Timestamp + toIntervalNanosecond(Duration), ${outputExpr} != '') AS outputTool,
              groupUniqArrayIf(20)((PromptName, PromptVersion), PromptName != '') AS prompts
       FROM ${this.spans} WHERE TraceId IN {ids:Array(String)} AND ${TENANT_SQL} AND ${clause} GROUP BY TraceId`,
      { ...params, ...tenantParams(scope), ids: roots.map((r) => String(r.TraceId)) },
    );
    for (const r of rows) {
      result.set(String(r.TraceId), {
        spanCount: num(r.spanCount),
        errorCount: num(r.errorCount),
        totalTokens: num(r.totalTokens),
        inputRaw: r.inputRaw ? String(r.inputRaw) : null,
        inputChat: Boolean(r.inputChat),
        outputRaw: r.outputRaw ? String(r.outputRaw) : null,
        outputChat: Boolean(r.outputChat),
        outputTool: Boolean(r.outputTool),
        prompts: promptRefs(r.prompts),
      });
    }
    return result;
  }

  async listConversations(q: ConversationListQuery): Promise<Page<ConversationSummary, ConversationCursor>> {
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const where = ["ParentSpanId = ''", "ConversationId != ''", clause];
    const p: Params = { ...params, limit: q.limit + 1 };

    where.push(TENANT_SQL);
    Object.assign(p, tenantParams(q.scope));
    if (q.hasErrors) {
      where.push(
        `ConversationId IN (SELECT ConversationId FROM ${this.spans} WHERE ${TENANT_SQL} AND ConversationId != '' AND StatusCode = ${ERROR} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`,
      );
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    if (q.text) {
      where.push(
        `ConversationId IN (SELECT ConversationId FROM ${this.spans} WHERE ${TENANT_SQL} AND ConversationId != '' AND ${textMatch(q.searchIn)} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`,
      );
      p.text = q.text;
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    if (q.revision) {
      where.push("startsWith(Revision, {revision:String})");
      p.revision = q.revision.toLowerCase();
    }
    if (q.harness) {
      where.push(
        `ConversationId IN (SELECT ConversationId FROM ${this.spans} WHERE ${TENANT_SQL} AND ConversationId != '' AND Harness = {harness:String} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`,
      );
      p.harness = q.harness;
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    if (q.promptName) {
      // el prompt lo marca el span que lo usa (no la raíz del turno): la conversación entra si algún span suyo lo usó (ADR-068)
      const version = q.promptVersion ? " AND PromptVersion = {promptVersion:UInt32}" : "";
      where.push(
        `ConversationId IN (SELECT ConversationId FROM ${this.spans} WHERE ${TENANT_SQL} AND ConversationId != '' AND PromptName = {promptName:String}${version} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64}))`,
      );
      p.promptName = q.promptName;
      if (q.promptVersion) p.promptVersion = q.promptVersion;
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
    }
    const sort: ConversationSort = q.sort ?? "recent";
    const asc = q.order === "asc";
    const dir = asc ? "ASC" : "DESC";
    const cmp = asc ? ">" : "<";
    const metricFilters = q.metricFilters ?? [];
    let found: Record<string, unknown>[];
    let valueOf: (r: Record<string, unknown>) => number;

    if (sort === "recent" && metricFilters.length === 0) {
      // camino habitual: solo la última actividad, sin agregar el resto de columnas
      const having = q.cursor ? `HAVING (lastUs, ConversationId) ${cmp} ({cursorUs:Int64}, {cursorId:String})` : "";
      if (q.cursor) {
        p.cursorUs = q.cursor.lastActivityUs;
        p.cursorId = q.cursor.conversationId;
      }
      found = await this.rows(
        `SELECT ConversationId, max(toUnixTimestamp64Micro(Timestamp)) AS lastUs
         FROM ${this.spans} WHERE ${where.join(" AND ")}
         GROUP BY ConversationId ${having}
         ORDER BY lastUs ${dir}, ConversationId ${dir} LIMIT {limit:UInt32}`,
        p,
      );
      valueOf = (r) => num(r.lastUs);
    } else {
      // con filtros o orden por cifras hay que agregar toda la conversación, no solo sus raíces
      p.toWithWindowMs = q.toMs + TRACE_WINDOW_MS;
      const conditions = metricFilters.map((f: ConversationMetricFilter, i) => {
        p[`mf${i}`] = f.value;
        return `${f.field}Value ${OPERATOR_SQL[f.op]} {mf${i}:Float64}`;
      });
      const sortExpr = sort === "recent" ? "toFloat64(lastUs)" : `${sort}Value`;
      if (q.cursor) {
        p.cursorValue = q.cursor.sortValue ?? q.cursor.lastActivityUs;
        p.cursorId = q.cursor.conversationId;
        conditions.push(`(sortValue, ConversationId) ${cmp} ({cursorValue:Float64}, {cursorId:String})`);
      }
      const used = new Set<ConversationMetric>(metricFilters.map((f) => f.field));
      if (sort !== "recent") used.add(sort);
      const metricCols = [...used].map((m) => `${METRIC_SQL[m]} AS ${m}Value`).join(", ");
      found = await this.rows(
        `SELECT ConversationId, lastUs, sortValue FROM (
           SELECT ConversationId, maxIf(toUnixTimestamp64Micro(Timestamp), ParentSpanId = '') AS lastUs${metricCols ? `, ${metricCols}` : ""}, ${sortExpr} AS sortValue
           FROM ${this.spans}
           WHERE ${TENANT_SQL} AND ConversationId IN (SELECT ConversationId FROM ${this.spans} WHERE ${where.join(" AND ")})
             AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64})
           GROUP BY ConversationId
           ${conditions.length ? `HAVING ${conditions.join(" AND ")}` : ""}
         ) ORDER BY sortValue ${dir}, ConversationId ${dir} LIMIT {limit:UInt32}`,
        p,
      );
      valueOf = (r) => num(r.sortValue);
    }
    const hasMore = found.length > q.limit;
    const page = found.slice(0, q.limit).map((r) => String(r.ConversationId));

    // 2) sus cifras, sobre toda la historia retenida
    const summaries = await this.conversationSummaries(q.scope, page, q.toMs);
    const items = page.map((id) => summaries.get(id)).filter((s): s is ConversationSummary => s !== undefined);
    const lastRow = found[q.limit - 1];
    return {
      items,
      nextCursor: hasMore && lastRow ? { lastActivityUs: num(lastRow.lastUs), conversationId: String(lastRow.ConversationId), ...(sort === "recent" ? {} : { sortValue: valueOf(lastRow) }) } : null,
    };
  }

  async getConversation(scope: TenantScope, conversationId: string, range: TimeRange): Promise<ConversationSummary | null> {
    const found = await this.conversationSummaries(scope, [conversationId], range.toMs);
    return found.get(conversationId) ?? null;
  }

  /** Cifras por conversación en una sola pasada sobre la columna `ConversationId` (ADR-012). */
  private async conversationSummaries(scope: TenantScope, ids: string[], toMs: number): Promise<Map<string, ConversationSummary>> {
    const result = new Map<string, ConversationSummary>();
    if (ids.length === 0) return result;
    const { clause, params } = await this.conversationRangeSql(scope, ids, toMs);

    const rows = await this.rows(
      `SELECT ConversationId,
              groupUniqArray(10)(ServiceName) AS services,
              uniqExactIf(TraceId, ParentSpanId = '') AS turns,
              min(toUnixTimestamp64Micro(Timestamp)) AS firstUs,
              maxIf(toUnixTimestamp64Micro(Timestamp) + intDiv(Duration, 1000), ParentSpanId = '') AS lastEndUs,
              countIf(ParentSpanId = '' AND StatusCode = ${ERROR}) AS errorTurns,
              uniqExactIf(SpanId, StatusCode = ${ERROR}) AS failedSpans,
              sumIf(TotalTokens, ${OP} = 'chat') AS totalTokens,
              sumIf(Duration, ParentSpanId = '') AS activeNs,
              groupUniqArrayIf(20)((PromptName, PromptVersion), PromptName != '') AS prompts,
              uniqExactIf(SpanId, ${OP} = 'execute_tool') AS toolCalls,
              groupUniqArrayIf(5)(${TOOL_NAME}, ${OP} = 'execute_tool') AS tools,
              groupUniqArrayIf(3)(${TOOL_NAME}, ${OP} = 'execute_tool' AND StatusCode = ${ERROR}) AS failedTools,
              uniqExactIf(SpanId, ${KIND} = 'retriever') AS retrievals,
              uniqExactIf(SpanId, SpanName = 'guardrail.blocked') AS guardrailBlocks,
              anyIf(Harness, Harness != '') AS harness,
              uniqExactIf(SpanId, ${attr("weldon.approval.decision")} = 'rejected' OR ${attr("weldon.sandbox.denied")} = 'true') AS permissionsDenied,
              uniqExactIf(SandboxId, SandboxId != '') AS sandboxCount
       FROM ${this.spans} WHERE ConversationId IN {ids:Array(String)} AND ${TENANT_SQL} AND ${clause} GROUP BY ConversationId`,
      { ...params, ...tenantParams(scope), ids },
    );
    for (const r of rows) {
      const id = String(r.ConversationId);
      result.set(id, {
        conversationId: id,
        serviceNames: ((r.services as string[]) ?? []).slice().sort(),
        startTimeUs: num(r.firstUs),
        lastActivityUs: num(r.lastEndUs),
        turnCount: num(r.turns),
        errorTurns: num(r.errorTurns),
        failedSpans: num(r.failedSpans),
        totalTokens: num(r.totalTokens),
        activeMs: nsToMs(r.activeNs),
        prompts: promptRefs(r.prompts),
        story: {
          toolCalls: num(r.toolCalls),
          tools: ((r.tools as string[]) ?? []).slice().sort(),
          failedTools: ((r.failedTools as string[]) ?? []).slice().sort(),
          retrievals: num(r.retrievals),
          guardrailBlocks: num(r.guardrailBlocks),
        },
        harness: String(r.harness ?? "") || null,
        permissionsDenied: num(r.permissionsDenied),
        sandboxCount: num(r.sandboxCount),
      });
    }
    return result;
  }

  async getConversationUsage(scope: TenantScope, ids: string[], toMs: number): Promise<Map<string, ConversationUsage>> {
    const result = new Map<string, ConversationUsage>();
    if (ids.length === 0) return result;
    const { clause, params } = await this.conversationRangeSql(scope, ids, toMs);
    const where = `ConversationId IN {ids:Array(String)} AND ${OP} = 'chat' AND ${TENANT_SQL} AND ${clause}`;
    // El span chat puede venir vacío (la llamada al modelo falló): la pregunta sigue en invoke_agent. Un mensaje que
    // frenó un guardarraíl nunca llegó al modelo y lo deja el agente en su propio span, como lee el detalle.
    const textWhere = `ConversationId IN {ids:Array(String)} AND (${OP} IN ('chat', 'invoke_agent') OR ${BLOCKED_TURN}) AND ${TENANT_SQL} AND ${clause}`;
    const inAttr = "SpanAttributes['gen_ai.input.messages']";
    const outAttr = "SpanAttributes['gen_ai.output.messages']";
    const stepIn = "SpanAttributes['memtrace.input']";
    const stepOut = "SpanAttributes['memtrace.output']";
    const us = "toUnixTimestamp64Micro(Timestamp)";
    const chat = (a: string) => `${OP} = 'chat' AND ${a} != ''`;
    const agent = `${OP} = 'invoke_agent' AND ${inAttr} != ''`;
    const blocked = (a: string) => `${BLOCKED_TURN} AND ${a} != ''`;
    const [first, usage] = await Promise.all([
      this.rows(
        `SELECT ConversationId,
                argMinIf(${inAttr}, Timestamp, ${chat(inAttr)}) AS chatInput, minIf(${us}, ${chat(inAttr)}) AS chatInputAt,
                argMinIf(${inAttr}, Timestamp, ${agent}) AS agentInput, minIf(${us}, ${agent}) AS agentInputAt,
                argMinIf(${stepIn}, Timestamp, ${blocked(stepIn)}) AS blockedInput, minIf(${us}, ${blocked(stepIn)}) AS blockedInputAt,
                argMaxIf(${outAttr}, Timestamp, ${chat(outAttr)}) AS chatOutput, maxIf(${us}, ${chat(outAttr)}) AS chatOutputAt,
                argMaxIf(${stepOut}, Timestamp, ${blocked(stepOut)}) AS blockedOutput, maxIf(${us}, ${blocked(stepOut)}) AS blockedOutputAt
         FROM ${this.spans} WHERE ${textWhere} GROUP BY ConversationId`,
        { ...params, ...tenantParams(scope), ids },
      ),
      this.rows(
        `SELECT ConversationId, sum(CostUsd) AS costUsd FROM ${this.spans} WHERE ${where} GROUP BY ConversationId`,
        { ...params, ...tenantParams(scope), ids },
      ),
    ]);
    for (const r of first) {
      const text = pickConversationText({
        chatInput: String(r.chatInput ?? ""), chatInputAt: num(r.chatInputAt),
        agentInput: String(r.agentInput ?? ""), agentInputAt: num(r.agentInputAt),
        blockedInput: String(r.blockedInput ?? ""), blockedInputAt: num(r.blockedInputAt),
        chatOutput: String(r.chatOutput ?? ""), chatOutputAt: num(r.chatOutputAt),
        blockedOutput: String(r.blockedOutput ?? ""), blockedOutputAt: num(r.blockedOutputAt),
      });
      result.set(String(r.ConversationId), { ...text, costUsd: null });
    }
    for (const r of usage) {
      const entry = result.get(String(r.ConversationId)) ?? { firstInput: null, lastOutput: null, costUsd: null };
      entry.costUsd = costOrNull(r.costUsd);
      result.set(String(r.ConversationId), entry);
    }
    return result;
  }

  async getConversationTraceIds(scope: TenantScope, ids: string[], toMs: number): Promise<Map<string, string[]>> {
    if (ids.length === 0) return new Map();
    const { clause, params } = await this.conversationRangeSql(scope, ids, toMs);
    const rows = await this.rows(
      `SELECT ConversationId, groupUniqArray(TraceId) AS traceIds FROM ${this.spans} WHERE ConversationId IN {ids:Array(String)} AND ${TENANT_SQL} AND ${clause} GROUP BY ConversationId`,
      { ...params, ...tenantParams(scope), ids },
    );
    return new Map(rows.map((r) => [String(r.ConversationId), (r.traceIds as unknown[]).map(String)]));
  }

  async getConversationMessages(scope: TenantScope, conversationId: string, range: TimeRange, maxSpans: number): Promise<{ records: ChatSpanRecord[]; truncated: boolean }> {
    const { clause, params } = await this.conversationRangeSql(scope, [conversationId], range.toMs);
    const rows = await this.rows(
      `SELECT TraceId, toUnixTimestamp64Micro(Timestamp) AS startUs,
              RequestModel AS model,
              SpanAttributes['gen_ai.input.messages'] AS input,
              SpanAttributes['gen_ai.output.messages'] AS output,
              ${BLOCKED_TURN} AS blocked,
              SpanAttributes['memtrace.input'] AS stepInput,
              SpanAttributes['memtrace.output'] AS stepOutput
       FROM ${this.spans}
       WHERE ConversationId = {conversationId:String} AND (${OP} = 'chat' OR blocked) AND ${TENANT_SQL} AND ${clause}
       ORDER BY Timestamp ASC LIMIT {limit:UInt32}`,
      { ...params, ...tenantParams(scope), conversationId, limit: maxSpans + 1 },
    );
    return {
      records: rows.slice(0, maxSpans).map((r) => ({
        traceId: String(r.TraceId),
        startTimeUs: num(r.startUs),
        model: r.model ? String(r.model) : null,
        ...(Number(r.blocked)
          ? guardrailTurn(r.stepInput ? String(r.stepInput) : null, r.stepOutput ? String(r.stepOutput) : null)
          : { inputMessages: r.input ? String(r.input) : null, outputMessages: r.output ? String(r.output) : null }),
      })),
      truncated: rows.length > maxSpans,
    };
  }

  async getTraceSpans(scope: TenantScope, traceId: string, maxSpans: number): Promise<TraceSpans | null> {
    // El índice se alimenta por bloque de inserción: una traza puede tener varias filas.
    // `+ 1` en endUs (aquí y en los otros lookups): al pasar de nanosegundos a microsegundos se trunca y se perdería el último span.
    const [bounds] = await this.rows(
      `SELECT count() AS n, toUnixTimestamp64Micro(min(Start)) AS startUs, toUnixTimestamp64Micro(max(End)) + 1 AS endUs
       FROM ${this.traceIndex} WHERE TraceId = {traceId:String}`,
      { traceId },
    );
    if (!bounds || num(bounds.n) === 0) return null;

    const rows = await this.rows(
      `SELECT SpanId, ParentSpanId, SpanName, ServiceName, ScopeName, toUnixTimestamp64Micro(Timestamp) AS startUs,
              Duration, StatusCode, StatusMessage, SpanAttributes, Revision, CostUsd AS costUsd,
              \`Events.Name\` AS evName, \`Events.Attributes\` AS evAttrs,
              arrayMap(t -> toUnixTimestamp64Micro(t), \`Events.Timestamp\`) AS evTs
       FROM ${this.spans}
       WHERE TraceId = {traceId:String} AND ${TENANT_SQL}
         AND Timestamp >= fromUnixTimestamp64Micro({startUs:Int64}) AND Timestamp <= fromUnixTimestamp64Micro({endUs:Int64})
       ORDER BY Timestamp ASC LIMIT {limit:UInt32}`,
      { ...tenantParams(scope), traceId, startUs: num(bounds.startUs), endUs: num(bounds.endUs), limit: maxSpans + 1 },
    );
    // El índice de trazas no conoce al tenant: si la traza es de otro experimento, aquí no hay spans y es como si no existiera.
    if (rows.length === 0) return null;

    const spans: Span[] = rows.slice(0, maxSpans).map((r) => {
      const evName = (r.evName as string[]) ?? [];
      const evAttrs = (r.evAttrs as Record<string, string>[]) ?? [];
      const evTs = (r.evTs as unknown[]) ?? [];
      return {
        spanId: String(r.SpanId),
        parentSpanId: r.ParentSpanId ? String(r.ParentSpanId) : null,
        name: String(r.SpanName),
        serviceName: String(r.ServiceName),
        scopeName: String(r.ScopeName),
        startTimeUs: num(r.startUs),
        durationMs: nsToMs(r.Duration),
        status: { code: toStatus(r.StatusCode), message: r.StatusMessage ? String(r.StatusMessage) : null },
        attributes: (r.SpanAttributes as Record<string, string>) ?? {},
        events: evName.map((name, i) => ({ name, timeUs: num(evTs[i]), attributes: evAttrs[i] ?? {} })),
        revision: r.Revision ? String(r.Revision) : null,
        costUsd: costOrNull(r.costUsd),
      };
    });
    return { spans, truncated: rows.length > maxSpans };
  }

  /** Latencia (span raíz) y tokens de LLM por modelo de varias trazas, en una sola consulta acotada por la ventana temporal de esas trazas. */
  async getTraceStatsForTraces(scope: TenantScope, traceIds: string[]): Promise<Map<string, TraceStats>> {
    const result = new Map<string, TraceStats>();
    if (traceIds.length === 0) return result;

    const [bounds] = await this.rows(
      `SELECT toUnixTimestamp64Micro(min(Start)) AS startUs, toUnixTimestamp64Micro(max(End)) + 1 AS endUs
       FROM ${this.traceIndex} WHERE TraceId IN {ids:Array(String)}`,
      { ids: traceIds },
    );
    if (!bounds || bounds.startUs == null) return result;

    const rows = await this.rows(
      `SELECT TraceId,
              RequestModel AS model,
              maxIf(Duration, ParentSpanId = '') AS rootNs,
              sumIf(InputTokens, ${OP} = 'chat') AS inputTokens,
              sumIf(OutputTokens, ${OP} = 'chat') AS outputTokens,
              countIf(${OP} = 'chat') AS chatCalls,
              sumIf(CostUsd, ${OP} = 'chat') AS costUsd,
              groupUniqArrayIf(20)((PromptName, PromptVersion), PromptName != '') AS prompts
       FROM ${this.spans}
       WHERE TraceId IN {ids:Array(String)} AND ${TENANT_SQL}
         AND Timestamp >= fromUnixTimestamp64Micro({startUs:Int64}) AND Timestamp <= fromUnixTimestamp64Micro({endUs:Int64})
       GROUP BY TraceId, model`,
      { ...tenantParams(scope), ids: traceIds, startUs: num(bounds.startUs), endUs: num(bounds.endUs) },
    );

    for (const r of rows) {
      const traceId = String(r.TraceId);
      const stats = result.get(traceId) ?? { traceId, durationMs: 0, byModel: [], prompts: [] };
      stats.durationMs = Math.max(stats.durationMs, nsToMs(r.rootNs));
      // la traza se parte en una fila por modelo: las versiones de prompt se juntan sin repetir
      for (const p of promptRefs(r.prompts)) {
        if (!stats.prompts.some((q) => q.name === p.name && q.version === p.version)) stats.prompts.push(p);
      }
      if (num(r.chatCalls) > 0) {
        stats.byModel.push({ model: r.model ? String(r.model) : null, inputTokens: num(r.inputTokens), outputTokens: num(r.outputTokens), costUsd: costOrNull(r.costUsd) });
      }
      result.set(traceId, stats);
    }
    return result;
  }

  /** Igual que `getTraceSpans` pero para varias trazas en una sola consulta (vista de árbol de conversación). */
  async getTraceSpansForTraces(scope: TenantScope, traceIds: string[], maxSpansPerTrace: number): Promise<Map<string, TraceSpans>> {
    const result = new Map<string, TraceSpans>();
    if (traceIds.length === 0) return result;

    const [bounds] = await this.rows(
      `SELECT toUnixTimestamp64Micro(min(Start)) AS startUs, toUnixTimestamp64Micro(max(End)) + 1 AS endUs
       FROM ${this.traceIndex} WHERE TraceId IN {ids:Array(String)}`,
      { ids: traceIds },
    );
    if (!bounds || bounds.startUs == null) return result;

    // rn cuenta los spans de cada traza por separado: permite truncar cada una a `maxSpansPerTrace` sin
    // que una traza grande se coma el presupuesto de las demás.
    const rows = await this.rows(
      `SELECT SpanId, TraceId, ParentSpanId, SpanName, ServiceName, ScopeName, startUs,
              Duration, StatusCode, StatusMessage, SpanAttributes, Revision, costUsd, evName, evAttrs, evTs
       FROM (
         SELECT SpanId, TraceId, ParentSpanId, SpanName, ServiceName, ScopeName, toUnixTimestamp64Micro(Timestamp) AS startUs,
                Duration, StatusCode, StatusMessage, SpanAttributes, Revision, CostUsd AS costUsd,
                \`Events.Name\` AS evName, \`Events.Attributes\` AS evAttrs,
                arrayMap(t -> toUnixTimestamp64Micro(t), \`Events.Timestamp\`) AS evTs,
                row_number() OVER (PARTITION BY TraceId ORDER BY Timestamp ASC) AS rn
         FROM ${this.spans}
         WHERE TraceId IN {ids:Array(String)} AND ${TENANT_SQL}
           AND Timestamp >= fromUnixTimestamp64Micro({startUs:Int64}) AND Timestamp <= fromUnixTimestamp64Micro({endUs:Int64})
       )
       WHERE rn <= {maxSpansPerTrace:UInt32}
       ORDER BY TraceId ASC, startUs ASC`,
      { ...tenantParams(scope), ids: traceIds, startUs: num(bounds.startUs), endUs: num(bounds.endUs), maxSpansPerTrace: maxSpansPerTrace + 1 },
    );

    const byTraceId = new Map<string, Row[]>();
    for (const r of rows) {
      const traceId = String(r.TraceId);
      const list = byTraceId.get(traceId) ?? [];
      list.push(r);
      byTraceId.set(traceId, list);
    }

    for (const [traceId, group] of byTraceId) {
      const page = group.slice(0, maxSpansPerTrace);
      const spans: Span[] = page.map((r) => {
        const evName = (r.evName as string[]) ?? [];
        const evAttrs = (r.evAttrs as Record<string, string>[]) ?? [];
        const evTs = (r.evTs as unknown[]) ?? [];
        return {
          spanId: String(r.SpanId),
          parentSpanId: r.ParentSpanId ? String(r.ParentSpanId) : null,
          name: String(r.SpanName),
          serviceName: String(r.ServiceName),
          scopeName: String(r.ScopeName),
          startTimeUs: num(r.startUs),
          durationMs: nsToMs(r.Duration),
          status: { code: toStatus(r.StatusCode), message: r.StatusMessage ? String(r.StatusMessage) : null },
          attributes: (r.SpanAttributes as Record<string, string>) ?? {},
          events: evName.map((name, i) => ({ name, timeUs: num(evTs[i]), attributes: evAttrs[i] ?? {} })),
          revision: r.Revision ? String(r.Revision) : null,
          costUsd: costOrNull(r.costUsd),
        };
      });
      result.set(traceId, { spans, truncated: group.length > maxSpansPerTrace });
    }
    return result;
  }

  async getConnectionSpans(q: TimeRange & { scope: TenantScope }): Promise<ConnectionSpans[]> {
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const peer = "SpanAttributes['memtrace.peer_agent']";
    const rows = await this.rows(
      `SELECT if(${OP} = 'execute_tool', ${TOOL_NAME}, '') AS tool, McpServer AS mcpServer, ${peer} AS peerAgent,
              count() AS calls, countIf(StatusCode = ${ERROR}) AS errors, argMax(TraceId, Timestamp) AS traceId,
              toUnixTimestamp64Milli(min(Timestamp)) AS firstMs, toUnixTimestamp64Milli(max(Timestamp)) AS lastMs
         FROM ${this.spans} WHERE ${clause} AND ${TENANT_SQL} AND (${OP} = 'execute_tool' OR McpServer != '' OR ${peer} != '')
        GROUP BY tool, mcpServer, peerAgent ORDER BY calls DESC LIMIT 500`,
      { ...params, ...tenantParams(q.scope) },
    );
    return rows.map((r) => ({
      tool: r.tool ? String(r.tool) : null,
      mcpServer: r.mcpServer ? String(r.mcpServer) : null,
      peerAgent: r.peerAgent ? String(r.peerAgent) : null,
      calls: num(r.calls),
      errors: num(r.errors),
      traceId: r.traceId ? String(r.traceId) : null,
      firstSeenAt: new Date(num(r.firstMs)),
      lastSeenAt: new Date(num(r.lastMs)),
    }));
  }

  /** Uso de un agente en `[fromMs, toMs)` para las alertas de uso (ADR-086). */
  async getUsage({ scope, fromMs, toMs }: { scope: TenantScope; fromMs: number; toMs: number }): Promise<UsageTotals> {
    const where = `Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toMs:Int64}) AND ${TENANT_SQL}`;
    const p: Params = { fromMs, toMs, ...tenantParams(scope) };
    const [totals, busiest] = await Promise.all([
      this.rows(
        `SELECT count() AS spans, toUnixTimestamp64Milli(min(Timestamp)) AS firstMs, countIf(ParentSpanId = '') AS requests,
                countIf(${OP} = 'chat') AS modelCalls, sumIf(TotalTokens, ${OP} = 'chat') AS tokens, sumIf(CostUsd, ${OP} = 'chat') AS costUsd
         FROM ${this.spans} WHERE ${where}`,
        p,
      ),
      this.rows(`SELECT count() AS calls FROM ${this.spans} WHERE ${where} AND ${OP} = 'chat' GROUP BY TraceId ORDER BY calls DESC LIMIT 1`, p),
    ]);
    const t = totals[0] ?? {};
    return {
      tokens: num(t.tokens),
      modelCalls: num(t.modelCalls),
      requests: num(t.requests),
      costUsd: num(t.costUsd),
      maxCallsPerRequest: num(busiest[0]?.calls),
      firstMs: num(t.spans) > 0 ? num(t.firstMs) : null,
    };
  }

  async getOverview(q: MetricsQuery): Promise<MetricsOverview> {
    if (q.stored && q.bucketSeconds % 3600 === 0) {
      const plan = await this.overviewPlan(q);
      if (plan) return this.storedOverview(q, plan);
    }
    const { clause, params } = ClickHouseTraceRepository.range(q.fromMs, q.toMs);
    const svc = ` AND ${TENANT_SQL}`;
    const p: Params = { ...params, bucket: q.bucketSeconds, ...tenantParams(q.scope) };
    const from = `FROM ${this.spans} WHERE ${clause}${svc}`;
    const bucket = "intDiv(toUnixTimestamp(Timestamp), {bucket:UInt32}) * {bucket:UInt32}";

    const [totals, spanTotals, series, tokenSeries, models, tools] = await Promise.all([
      this.rows(
        `SELECT count() AS traces, countIf(StatusCode = ${ERROR}) AS errorTraces,
                quantiles(0.5, 0.95, 0.99)(Duration) AS q ${from} AND ParentSpanId = ''`,
        p,
      ),
      this.rows(
        `SELECT count() AS spans, uniqExactIf(ConversationId, ConversationId != '') AS conversations, sumIf(InputTokens, ${OP} = 'chat') AS inputTokens,
                sumIf(OutputTokens, ${OP} = 'chat') AS outputTokens,
                sumIf(TotalTokens, ${OP} = 'chat') AS totalTokens,
                sumIf(CostUsd, ${OP} = 'chat') AS costUsd ${from}`,
        p,
      ),
      this.rows(
        `SELECT ${bucket} AS bucket, count() AS traces, countIf(StatusCode = ${ERROR}) AS errorTraces,
                quantile(0.95)(Duration) AS p95 ${from} AND ParentSpanId = '' GROUP BY bucket ORDER BY bucket`,
        p,
      ),
      this.rows(
        `SELECT ${bucket} AS bucket, sum(TotalTokens) AS tokens ${from} AND ${OP} = 'chat' GROUP BY bucket`,
        p,
      ),
      this.rows(
        `SELECT RequestModel AS model, count() AS calls,
                sum(InputTokens) AS inputTokens, sum(OutputTokens) AS outputTokens, sum(CostUsd) AS costUsd,
                quantile(0.95)(Duration) AS p95 ${from} AND ${OP} = 'chat' GROUP BY model ORDER BY calls DESC LIMIT 50`,
        p,
      ),
      this.rows(
        `SELECT ${TOOL_NAME} AS tool,
                count() AS calls, countIf(StatusCode = ${ERROR}) AS errors, quantile(0.95)(Duration) AS p95,
                anyIf(McpServer, McpServer != '') AS mcpServer
         ${from} AND ${OP} = 'execute_tool' GROUP BY tool ORDER BY calls DESC LIMIT 50`,
        p,
      ),
    ]);

    return ClickHouseTraceRepository.overviewOf(q, { totals, spanTotals, series, tokenSeries, models, tools });
  }

  private static overviewOf(q: MetricsQuery, { totals, spanTotals, series, tokenSeries, models, tools }: Record<"totals" | "spanTotals" | "series" | "tokenSeries" | "models" | "tools", Row[]>): MetricsOverview {
    const t = totals[0] ?? {};
    const quantiles = (t.q as unknown[]) ?? [];
    const traces = num(t.traces);
    const errorTraces = num(t.errorTraces);
    const tokensByBucket = new Map(tokenSeries.map((r) => [num(r.bucket), num(r.tokens)]));
    const timeseries = series.map((r) => ({
      bucketStartMs: num(r.bucket) * 1000,
      traces: num(r.traces),
      errorTraces: num(r.errorTraces),
      p95Ms: nsToMs(r.p95),
      totalTokens: tokensByBucket.get(num(r.bucket)) ?? 0,
    }));
    // buckets con tokens pero sin ningún span raíz (raíz fuera del rango)
    const seen = new Set(timeseries.map((x) => x.bucketStartMs));
    for (const [b, tokens] of tokensByBucket) {
      if (!seen.has(b * 1000)) timeseries.push({ bucketStartMs: b * 1000, traces: 0, errorTraces: 0, p95Ms: 0, totalTokens: tokens });
    }
    timeseries.sort((a, b) => a.bucketStartMs - b.bucketStartMs);

    const s = spanTotals[0] ?? {};
    return {
      bucketSeconds: q.bucketSeconds,
      totals: {
        traces,
        spans: num(s.spans),
        conversations: num(s.conversations),
        errorTraces,
        errorRate: traces > 0 ? errorTraces / traces : 0,
        inputTokens: num(s.inputTokens),
        outputTokens: num(s.outputTokens),
        totalTokens: num(s.totalTokens),
        costUsd: num(spanTotals[0]?.costUsd),
      },
      latencyMs: { p50: nsToMs(quantiles[0]), p95: nsToMs(quantiles[1]), p99: nsToMs(quantiles[2]) },
      timeseries,
      byModel: models.map((r) => ({
        model: String(r.model || "unknown"),
        calls: num(r.calls),
        inputTokens: num(r.inputTokens),
        outputTokens: num(r.outputTokens),
        p95Ms: nsToMs(r.p95),
        costUsd: costOrNull(r.costUsd),
      })),
      byTool: tools.map((r) => ({
        tool: String(r.tool),
        calls: num(r.calls),
        errors: num(r.errors),
        p95Ms: nsToMs(r.p95),
        mcpServer: r.mcpServer ? String(r.mcpServer) : null,
      })),
    };
  }

  async getMemPatterns(q: TimeRange & { scope: TenantScope }): Promise<MemPatterns> {
    const p: Params = { ...tenantParams(q.scope) };
    const tenant = TENANT_SQL;
    const latest = await this.rows<{ runAtMs: number | null }>(
      `SELECT toUnixTimestamp64Milli(maxOrNull(RunAt)) AS runAtMs FROM ${this.spans.replace("otel_traces", "mem_discovery_runs")}
       WHERE ${tenant} AND RunAt >= fromUnixTimestamp64Milli({fromMs:Int64}) AND RunAt <= fromUnixTimestamp64Milli({toMs:Int64})`,
      { ...p, fromMs: q.fromMs, toMs: q.toMs },
    );
    const rawRunAtMs = latest[0]?.runAtMs;
    const runAtMs = rawRunAtMs == null ? null : num(rawRunAtMs);
    if (runAtMs === null) return { runAtMs: null, episodes: 0, failed: 0, unexplained: 0, goalClusters: 0, findings: [] };

    const [runRows, findingRows] = await Promise.all([
      this.rows<Record<string, unknown>>(
        `SELECT Episodes, Failed, Unexplained, GoalClusters, toUnixTimestamp64Milli(RunAt) AS runAtMs
         FROM ${this.spans.replace("otel_traces", "mem_discovery_runs")} FINAL
         WHERE ${tenant} AND RunAt = fromUnixTimestamp64Milli({runAtMs:Int64}) LIMIT 1`,
        { ...p, runAtMs },
      ),
      this.rows<Record<string, unknown>>(
        `SELECT FindingId, Cause, Rule, Support, Failures, FailureRate, Lift, PValue, DecisiveStep, DecisiveError,
                ToolSequence, OccurrenceByPrompt, ExampleTraceIds
         FROM ${this.spans.replace("otel_traces", "mem_findings")} FINAL
         WHERE ${tenant} AND RunAt = fromUnixTimestamp64Milli({runAtMs:Int64}) ORDER BY Failures DESC, Support DESC`,
        { ...p, runAtMs },
      ),
    ]);
    const r = runRows[0] ?? {};
    return {
      runAtMs,
      episodes: num(r.Episodes),
      failed: num(r.Failed),
      unexplained: num(r.Unexplained),
      goalClusters: num(r.GoalClusters),
      findings: findingRows.map((f) => ({
        findingId: String(f.FindingId), cause: String(f.Cause), rule: String(f.Rule), support: num(f.Support), failures: num(f.Failures),
        failureRate: num(f.FailureRate), lift: num(f.Lift), pValue: num(f.PValue), decisiveStep: String(f.DecisiveStep),
        decisiveError: String(f.DecisiveError), toolSequence: String(f.ToolSequence), occurrenceByPrompt: (f.OccurrenceByPrompt as Record<string, number>) ?? {},
        exampleTraceIds: ((f.ExampleTraceIds as unknown[]) ?? []).map(String),
      })),
    };
  }
}
