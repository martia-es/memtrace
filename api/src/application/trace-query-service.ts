import type { BoardQuery } from "@/domain/metrics";
import type { ConnectionSpans } from "@/domain/assistant-registry";
import type { ConversationMetricFilter, ConversationSort, SearchScope } from "@/domain/conversation-filter";
import type { ConversationCursor, ConversationListItem, ConversationSummary } from "@/domain/conversation";
import { ConversationNotFoundError, SandboxNotFoundError, TraceNotFoundError, ValidationError } from "@/domain/errors";
import {
  chooseBucketSeconds,
  fillTimeseries,
  type AttributeKeyCount,
  type AttributeValueCount,
  type CustomMetricDefinition,
  type CustomMetricResult,
  type MetricsOverview,
  type ServiceUsage,
  type StepKindCount,
} from "@/domain/metrics";
import { summarizeErrors, type ErrorOverview } from "@/domain/error-categories";
import { MAX_RETENTION_DAYS } from "@/domain/retention";
import { MAX_RANGE_MS, resolveTimeRange, type TimeRange } from "@/domain/time-range";
import { previewOf, toSpanRow, type SpanCursor, type SpanRow } from "@/domain/span-row";
import { buildTranscript, lastOf, parseMessages, type Transcript } from "@/domain/transcript";
import type { Page, PageCursor, TraceDetail, TraceSummary } from "@/domain/trace";
import { buildTraceDetail } from "@/domain/tree";
import { toPricingCatalog, type ModelPricing, type PricingCatalog } from "@/domain/pricing";
import { telemetryOf, type ItemTelemetry } from "@/domain/evaluation";
import type { TenantScope } from "@/domain/tenant";
import type { RevisionSummary, TraceRepository } from "./ports/trace-repository";
import { ttlSecondsFor, type ReadCache } from "./read-cache";
import { type SandboxActivity, type SandboxItem, type SandboxSort, type SandboxState, sandboxState } from "@/domain/sandbox";

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
export const MAX_SPANS_PER_TRACE = 5000;
/** Eventos de un sandbox que se devuelven en su detalle; si hay más, se marca `truncated`. */
export const SANDBOX_ACTIVITY_LIMIT = 1000;
/** El catálogo de precios (ADR-025) se sincroniza una vez al día: cachearlo en memoria evita una consulta extra por request. */
const PRICING_CACHE_TTL_MS = 5 * 60 * 1000;
/** Longitud máxima del título de una conversación (su primer mensaje de usuario). */
const CONVERSATION_TITLE_CHARS = 120;
/** Más bajo que `MAX_SPANS_PER_TRACE`: la vista de árbol de conversación carga varias trazas a la vez. */
export const MAX_SPANS_PER_TRACE_IN_TREE = 2000;
export const MAX_CHAT_SPANS_PER_TRANSCRIPT = 500;

export interface ListTracesInput {
  from?: Date;
  to?: Date;
  scope: TenantScope;
  status?: "ok" | "error";
  hasErrors?: boolean;
  minDurationMs?: number;
  text?: string;
  conversationId?: string;
  revision?: string;
  promptName?: string;
  promptVersion?: number;
  limit?: number;
  cursor?: PageCursor;
}

export interface ListConversationsInput {
  from?: Date;
  to?: Date;
  scope: TenantScope;
  hasErrors?: boolean;
  text?: string;
  revision?: string;
  harness?: string;
  promptName?: string;
  promptVersion?: number;
  searchIn?: SearchScope;
  metricFilters?: ConversationMetricFilter[];
  sort?: ConversationSort;
  order?: "asc" | "desc";
  limit?: number;
  cursor?: ConversationCursor;
}

export interface ListSpansInput {
  from?: Date;
  to?: Date;
  scope: TenantScope;
  kind?: string;
  model?: string;
  status?: "ok" | "error";
  text?: string;
  conversationId?: string;
  revision?: string;
  promptName?: string;
  promptVersion?: number;
  limit?: number;
  cursor?: SpanCursor;
}

export interface ConversationDetail {
  conversation: ConversationListItem;
  turns: Page<TraceSummary>;
}

/** Casos de uso de consulta. Los adapters de entrada solo hablan con esta clase. */
/** Los rangos con puntos de una hora o más salen de los totales guardados; los cortos, de los spans (ADR-106). */
const isLong = ({ fromMs, toMs }: { fromMs: number; toMs: number }) => chooseBucketSeconds(fromMs, toMs) >= 3600;

export class TraceQueryService {
  private pricingCache: { atMs: number; catalog: PricingCatalog } | null = null;

  constructor(
    private readonly repository: TraceRepository,
    private readonly now: () => number = Date.now,
    /** Días de retención efectivos de un `service.name` (o el techo si no se indica). Sin él se asume el techo (workers). */
    private readonly retentionDays: (service?: string) => Promise<number> = async () => MAX_RETENTION_DAYS,
    /** Caché compartida y single-flight de las lecturas que repite todo el equipo (ADR-109). Sin ella, cada petición consulta. */
    private readonly cache?: ReadCache,
  ) {}

  /** Ejecuta `compute` con el rango redondeado a la ventana del TTL y pasando por la caché, si la hay. */
  private cached<T>(scope: TenantScope, name: string, range: TimeRange, params: unknown, compute: (range: TimeRange) => Promise<T>): Promise<T> {
    if (!this.cache) return compute(range);
    const snapped = this.cache.snap(range);
    return this.cache.run(scope, name, { params, ...snapped }, ttlSecondsFor(snapped.toMs - snapped.fromMs), () => compute(snapped));
  }

  private async pricingCatalog(): Promise<PricingCatalog> {
    const nowMs = this.now();
    if (this.pricingCache && nowMs - this.pricingCache.atMs < PRICING_CACHE_TTL_MS) return this.pricingCache.catalog;
    const catalog = toPricingCatalog(await this.repository.getModelPricing());
    this.pricingCache = { atMs: nowMs, catalog };
    return catalog;
  }

  /** Catálogo de precios vigente, para quien calcula costes fuera de este servicio (ADR-025, ADR-069). */
  getPricingCatalog(): Promise<PricingCatalog> {
    return this.pricingCatalog();
  }

  /** Catálogo de precios completo, para la vista de precios por modelo (ADR-025). */
  listModelPricing(): Promise<ModelPricing[]> {
    return this.repository.getModelPricing();
  }

  private pageSize(value: number | undefined): number {
    const limit = value ?? DEFAULT_PAGE_SIZE;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new ValidationError("Invalid limit", { limit: `must be an integer between 1 and ${MAX_PAGE_SIZE}` });
    }
    return limit;
  }

  listConversations(input: ListConversationsInput): Promise<Page<ConversationListItem, ConversationCursor>> {
    // las entradas inválidas fallan ya, no dentro de la promesa
    const filters = { scope: input.scope, hasErrors: input.hasErrors, text: input.text, revision: input.revision, harness: input.harness, promptName: input.promptName, promptVersion: input.promptVersion, searchIn: input.searchIn, metricFilters: input.metricFilters, sort: input.sort, order: input.order, limit: this.pageSize(input.limit), cursor: input.cursor };
    return this.cached(input.scope, "conversations", resolveTimeRange(input, this.now()), filters, (range) =>
      this.repository.listConversations({ ...range, ...filters }).then(async (page) => ({ items: await this.withHighlights(input.scope, page.items), nextCursor: page.nextCursor })),
    );
  }

  /** Título (primer mensaje del usuario) y coste de cada conversación. */
  private async withHighlights(scope: TenantScope, items: ConversationSummary[]): Promise<ConversationListItem[]> {
    if (items.length === 0) return [];
    const usage = await this.repository.getConversationUsage(scope, items.map((c) => c.conversationId), this.now());
    return items.map((c) => {
      const u = usage.get(c.conversationId);
      const opener = lastOf(parseMessages(u?.firstInput ?? null), "user");
      const answer = lastOf(parseMessages(u?.lastOutput ?? null), "assistant");
      return {
        ...c,
        title: opener ? opener.replace(/\s+/g, " ").slice(0, CONVERSATION_TITLE_CHARS) : null,
        lastOutput: answer ? answer.replace(/\s+/g, " ").slice(0, CONVERSATION_TITLE_CHARS) : null,
        costUsd: u?.costUsd ?? null,
      };
    });
  }

  /** Resumen de la conversación + sus turnos en orden cronológico (paginados). */
  async getConversation(scope: TenantScope, conversationId: string, input: { limit?: number; cursor?: PageCursor } = {}): Promise<ConversationDetail> {
    const limit = this.pageSize(input.limit);
    const toMs = this.now();
    const range = { fromMs: toMs - MAX_RANGE_MS, toMs };
    const [conversation, turns] = await Promise.all([
      this.repository.getConversation(scope, conversationId, range),
      this.repository.listTraces({ ...range, scope, conversationId, order: "asc", limit, cursor: input.cursor }),
    ]);
    if (!conversation) throw new ConversationNotFoundError(conversationId);
    const [withHighlights] = await this.withHighlights(scope, [conversation]);
    return { conversation: withHighlights!, turns };
  }

  /** Mensajes usuario/asistente de cada turno; solo hay contenido si el agente lo capturó (ADR-004). */
  async getTranscript(scope: TenantScope, conversationId: string): Promise<Transcript> {
    const toMs = this.now();
    const range = { fromMs: toMs - MAX_RANGE_MS, toMs };
    const [conversation, messages] = await Promise.all([
      this.repository.getConversation(scope, conversationId, range),
      this.repository.getConversationMessages(scope, conversationId, range, MAX_CHAT_SPANS_PER_TRANSCRIPT),
    ]);
    if (!conversation) throw new ConversationNotFoundError(conversationId);
    return buildTranscript(conversationId, messages.records, messages.truncated);
  }

  async listSpans(input: ListSpansInput): Promise<Page<SpanRow, SpanCursor>> {
    const { from, to, limit, ...filters } = input;
    const page = await this.repository.listSpans({ ...filters, ...resolveTimeRange({ from, to }, this.now()), limit: this.pageSize(limit) });
    return { items: page.items.map(toSpanRow), nextCursor: page.nextCursor };
  }

  listTraces(input: ListTracesInput): Promise<Page<TraceSummary>> {
    const limit = this.pageSize(input.limit);
    const filters = {
      scope: input.scope,
      status: input.status,
      hasErrors: input.hasErrors,
      minDurationMs: input.minDurationMs,
      text: input.text,
      conversationId: input.conversationId,
      revision: input.revision,
      promptName: input.promptName,
      promptVersion: input.promptVersion,
      limit,
      cursor: input.cursor,
    };
    return this.cached(input.scope, "traces", resolveTimeRange(input, this.now()), filters, (range) => this.repository.listTraces({ ...range, ...filters }));
  }

  async getTrace(scope: TenantScope, traceId: string): Promise<TraceDetail> {
    const found = await this.repository.getTraceSpans(scope, traceId, MAX_SPANS_PER_TRACE);
    if (!found || found.spans.length === 0) throw new TraceNotFoundError(traceId);
    return buildTraceDetail(traceId, found.spans, found.truncated);
  }

  /** Árbol de spans de cada turno de la conversación, en el mismo orden y página que `getConversation`. */
  async getConversationTraceTrees(scope: TenantScope, conversationId: string, input: { limit?: number; cursor?: PageCursor } = {}): Promise<Page<TraceDetail>> {
    const limit = this.pageSize(input.limit);
    const toMs = this.now();
    const range = { fromMs: toMs - MAX_RANGE_MS, toMs };
    const [conversation, turns] = await Promise.all([
      this.repository.getConversation(scope, conversationId, range),
      this.repository.listTraces({ ...range, scope, conversationId, order: "asc", limit, cursor: input.cursor }),
    ]);
    if (!conversation) throw new ConversationNotFoundError(conversationId);

    const traceIds = turns.items.map((t) => t.traceId);
    const byTraceId = await this.repository.getTraceSpansForTraces(scope, traceIds, MAX_SPANS_PER_TRACE_IN_TREE);
    const items = traceIds
      .map((traceId) => ({ traceId, found: byTraceId.get(traceId) }))
      .filter(({ found }) => found && found.spans.length > 0)
      .map(({ traceId, found }) => buildTraceDetail(traceId, found!.spans, found!.truncated));
    return { items, nextCursor: turns.nextCursor };
  }

  /** Latencia, tokens y coste de las trazas dadas (items de una run de evaluación, ADR-044). Las que no existen (aún o ya expiradas) no aparecen. */
  async getItemTelemetry(scope: TenantScope, traceIds: string[]): Promise<Map<string, ItemTelemetry>> {
    const unique = [...new Set(traceIds)];
    if (unique.length === 0) return new Map();
    const stats = await this.repository.getTraceStatsForTraces(scope, unique);
    return new Map([...stats].map(([traceId, s]) => [traceId, telemetryOf(s)]));
  }

  async getConnectionSpans(scope: TenantScope, from: Date, to: Date): Promise<ConnectionSpans[]> {
    return this.repository.getConnectionSpans({ scope, fromMs: from.getTime(), toMs: to.getTime() });
  }

  async getOverview(input: { from?: Date; to?: Date; scope: TenantScope; stored?: boolean }): Promise<MetricsOverview & { fromMs: number; toMs: number }> {
    return this.cached(input.scope, "overview", resolveTimeRange(input, this.now()), { stored: input.stored }, (range) => this.computeOverview(input, range));
  }

  private async computeOverview(input: { scope: TenantScope; stored?: boolean }, { fromMs, toMs }: TimeRange): Promise<MetricsOverview & { fromMs: number; toMs: number }> {
    const chosen = chooseBucketSeconds(fromMs, toMs);
    // los totales guardados son por hora (ADR-106): los puntos de la gráfica tienen que ser horas enteras
    const bucketSeconds = input.stored && chosen >= 3600 ? Math.ceil(chosen / 3600) * 3600 : chosen;
    const overview = await this.repository.getOverview({ fromMs, toMs, scope: input.scope, bucketSeconds, stored: input.stored && chosen >= 3600 });
    return {
      ...overview,
      bucketSeconds, // el servicio es la autoridad: la serie rellena y el valor anunciado deben coincidir
      timeseries: fillTimeseries(overview.timeseries, fromMs, toMs, bucketSeconds),
      fromMs,
      toMs,
    };
  }

  /** Errores del rango en lenguaje de negocio (ADR-066), comparados con el periodo anterior de igual duración. */
  async getErrorOverview(input: { from?: Date; to?: Date; scope: TenantScope }): Promise<ErrorOverview> {
    return this.cached(input.scope, "errors", resolveTimeRange(input, this.now()), null, (range) => this.computeErrorOverview(input, range));
  }

  private async computeErrorOverview(input: { scope: TenantScope }, range: TimeRange): Promise<ErrorOverview> {
    const candidate = { fromMs: range.fromMs - (range.toMs - range.fromMs), toMs: range.fromMs };
    // más allá de la retención no hay datos y "0 antes" haría parecer nuevo cualquier error
    const retentionMs = (await this.retentionDays(input.scope.serviceName)) * 86_400_000;
    const previousRange = candidate.fromMs >= this.now() - retentionMs ? candidate : null;
    const [current, previous] = await Promise.all([
      this.repository.listErrorGroups({ ...range, scope: input.scope, stored: isLong(range) }),
      previousRange ? this.repository.listErrorGroups({ ...previousRange, scope: input.scope, stored: isLong(previousRange) }) : null,
    ]);
    return summarizeErrors(current, previous, range, previousRange);
  }

  getMemPatterns(input: { from?: Date; to?: Date; scope: TenantScope }) {
    return this.repository.getMemPatterns({ ...resolveTimeRange(input, this.now()), scope: input.scope });
  }

  /** Sandboxes que el harness reportó en el rango, con el estado según su última señal (MemTrace no ve el contenedor). */
  async listSandboxes(input: { from?: Date; to?: Date; scope: TenantScope; harness?: string; search?: string; state?: SandboxState; denied?: boolean; sort?: SandboxSort; page?: number; limit?: number }) {
    const now = this.now();
    const limit = this.pageSize(input.limit);
    const found = await this.repository.listSandboxes({
      ...resolveTimeRange(input, now), scope: input.scope, harness: input.harness, search: input.search, state: input.state, denied: input.denied,
      sort: input.sort ?? "recent", offset: ((input.page ?? 1) - 1) * limit, limit, nowMs: now,
    });
    const items: SandboxItem[] = found.items.map((s) => ({ ...s, state: sandboxState(s.lastEvent, s.lastSignalUs, now) }));
    return { items, total: found.counts[input.state ?? "all"], counts: found.counts, harnesses: found.harnesses };
  }

  async getSandbox(scope: TenantScope, id: string, input: { from?: Date; to?: Date } = {}): Promise<{ sandbox: SandboxItem; activity: SandboxActivity[]; truncated: boolean }> {
    const now = this.now();
    const found = await this.repository.getSandbox(scope, id, resolveTimeRange(input, now), SANDBOX_ACTIVITY_LIMIT);
    if (!found) throw new SandboxNotFoundError(id);
    return { sandbox: { ...found.summary, state: sandboxState(found.summary.lastEvent, found.summary.lastSignalUs, now) }, activity: found.activity, truncated: found.truncated };
  }

  /** Commits vistos en el rango (para elegirlos en el filtro de versión). */
  listRevisions(input: { from?: Date; to?: Date; scope: TenantScope }): Promise<RevisionSummary[]> {
    return this.repository.listRevisions({ ...resolveTimeRange(input, this.now()), scope: input.scope });
  }

  /** Solo los servicios de los experimentos que la persona puede leer (ADR-088). */
  listServices(input: { from?: Date; to?: Date }, scopes: TenantScope[]): Promise<string[]> {
    return this.repository.listServices(resolveTimeRange(input, this.now()), scopes);
  }

  async getUsageByServices(scopes: TenantScope[], input: { from?: Date; to?: Date }): Promise<{ fromMs: number; toMs: number; items: ServiceUsage[] }> {
    const { fromMs, toMs } = resolveTimeRange(input, this.now());
    const items = await this.repository.getUsageByServices(scopes, { fromMs, toMs });
    return { fromMs, toMs, items };
  }

  ping(): Promise<void> {
    return this.repository.ping();
  }

  /** `memtrace.step_type` distintos vistos en el rango, para el selector del builder de gráficos (ADR-027). */
  async getStepKinds(input: { from?: Date; to?: Date; scope: TenantScope }): Promise<{ fromMs: number; toMs: number; items: StepKindCount[] }> {
    return this.cached(input.scope, "step-kinds", resolveTimeRange(input, this.now()), null, async ({ fromMs, toMs }) => ({
      fromMs,
      toMs,
      items: await this.repository.getStepKinds({ fromMs, toMs, scope: input.scope }),
    }));
  }

  /** Valores distintos de un atributo, acotados a los step types dados (ADR-027): filtro/agrupación dinámicos. */
  async getAttributeValues(
    input: { from?: Date; to?: Date; scope: TenantScope; stepTypes: string[]; attribute: string },
  ): Promise<{ fromMs: number; toMs: number; items: AttributeValueCount[] }> {
    const { fromMs, toMs } = resolveTimeRange(input, this.now());
    const items = await this.repository.getAttributeValues({ fromMs, toMs, scope: input.scope, stepTypes: input.stepTypes, attribute: input.attribute });
    return { fromMs, toMs, items };
  }

  /** Claves de atributo vistas en los step types dados (ADR-030): alimenta los selectores de "group by"/"filter by". */
  async getAttributeKeys(
    input: { from?: Date; to?: Date; scope: TenantScope; stepTypes: string[] },
  ): Promise<{ fromMs: number; toMs: number; items: AttributeKeyCount[] }> {
    const { fromMs, toMs } = resolveTimeRange(input, this.now());
    const items = await this.repository.getAttributeKeys({ fromMs, toMs, scope: input.scope, stepTypes: input.stepTypes });
    return { fromMs, toMs, items };
  }

  /** Tarjetas de un tablero (backlog F12), con el texto de entrada ya recortado. */
  async getBoard(input: Omit<BoardQuery, "fromMs" | "toMs"> & { from?: Date; to?: Date }) {
    const columns = await this.repository.getBoard({ ...input, ...resolveTimeRange(input, this.now()) });
    return columns.map((column) => ({
      ...column,
      cards: column.cards.map(({ inputRaw, chat, ...card }) => ({ ...card, input: previewOf(inputRaw, "input", chat) })),
    }));
  }

  /** Calcula un gráfico custom (ADR-027) sin persistirlo — guardarlo es responsabilidad de la identidad (Postgres). */
  async getCustomMetric(input: CustomMetricDefinition & { from?: Date; to?: Date; scope: TenantScope }): Promise<CustomMetricResult & { fromMs: number; toMs: number }> {
    const { fromMs, toMs } = resolveTimeRange(input, this.now());
    const bucketSeconds = input.chartType === "line" || input.chartType === "area" ? chooseBucketSeconds(fromMs, toMs) : undefined;
    const result = await this.repository.getCustomMetric({ ...input, fromMs, toMs, bucketSeconds });
    return { ...result, fromMs, toMs };
  }
}
