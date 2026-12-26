import type { ConnectionSpans } from "@/domain/assistant-registry";
import type { ConversationMetricFilter, ConversationSort, SearchScope } from "@/domain/conversation-filter";
import type { ErrorGroupsResult } from "@/domain/error-categories";
import type { ConversationCursor, ConversationSummary, ConversationUsage } from "@/domain/conversation";
import type { AttributeKeyCount, AttributeValueCount, CustomMetricQuery, CustomMetricResult, MetricsOverview, MetricsQuery, ServiceUsage, StepKindCount } from "@/domain/metrics";
import type { ArenaModel, ModelMatch } from "@/domain/model-quality";
import type { TokenUsage } from "@/domain/model-savings";
import type { ModelPricing } from "@/domain/pricing";
import type { ChatSpanRecord } from "@/domain/transcript";
import type { Span } from "@/domain/span";
import type { SandboxActivity, SandboxCounts, SandboxSort, SandboxState, SandboxSummary } from "@/domain/sandbox";
import type { SpanCursor, SpanRecord } from "@/domain/span-row";
import type { Page, PageCursor, TraceStats, TraceSummary } from "@/domain/trace";
import type { TimeRange } from "@/domain/time-range";
import type { TenantScope } from "@/domain/tenant";

export interface RevisionSummary {
  revision: string;
  traces: number;
  /** último momento (ms epoch) en que una traza de este commit llegó */
  lastSeenMs: number;
}

export interface MemFinding {
  findingId: string;
  cause: string;
  rule: string;
  support: number;
  failures: number;
  failureRate: number;
  lift: number;
  pValue: number;
  decisiveStep: string;
  decisiveError: string;
  toolSequence: string;
  occurrenceByPrompt: Record<string, number>;
  exampleTraceIds: string[];
}

export interface MemPatterns {
  runAtMs: number | null;
  episodes: number;
  failed: number;
  unexplained: number;
  goalClusters: number;
  findings: MemFinding[];
}

/** Lo que Mem tiene de un agente en el rango, para «Comprobar Mem». */
export interface MemReadiness {
  conversations: number;
  /** conversaciones cuyo resultado no es `unknown` */
  withSignal: number;
  environments: string[];
}

export interface TraceListQuery extends TimeRange {
  scope: TenantScope;
  /** estado del span raíz */
  status?: "ok" | "error";
  /** true: la traza contiene algún span fallido */
  hasErrors?: boolean;
  minDurationMs?: number;
  /** texto contenido en la entrada o salida capturadas de algún span de la traza (sin distinguir mayúsculas) */
  text?: string;
  /** solo los turnos de esta conversación */
  conversationId?: string;
  /** solo las trazas generadas por este commit (ADR-065) */
  revision?: string;
  /** solo las trazas con algún span que usó este prompt del registro, y opcionalmente esta versión (ADR-068) */
  promptName?: string;
  promptVersion?: number;
  /** desc (defecto): las más recientes primero; asc: cronológico (turnos de una conversación) */
  order?: "asc" | "desc";
  limit: number;
  cursor?: PageCursor;
}

export interface SandboxListQuery extends TimeRange {
  scope: TenantScope;
  harness?: string;
  /** texto contenido en el id o en la tarea, sin distinguir mayúsculas */
  search?: string;
  state?: SandboxState;
  /** true: solo los que tienen algún comando denegado */
  denied?: boolean;
  sort: SandboxSort;
  offset: number;
  limit: number;
  /** ahora, para calcular el estado dentro de la consulta */
  nowMs: number;
}

export interface SandboxPage {
  items: SandboxSummary[];
  counts: SandboxCounts;
  /** harnesses con algún sandbox en el rango, sin filtrar, para el selector */
  harnesses: string[];
}

export interface ConversationListQuery extends TimeRange {
  scope: TenantScope;
  /** true: la conversación contiene algún span fallido */
  hasErrors?: boolean;
  /** texto contenido en la entrada o salida capturadas de algún turno (sin distinguir mayúsculas) */
  text?: string;
  /** solo las conversaciones con algún turno generado por este commit, completo o prefijo (ADR-065) */
  revision?: string;
  /** solo las conversaciones de este harness (`service.name` de los spans con señal de harness, migración 024) */
  harness?: string;
  /** solo las conversaciones con algún span que usó este prompt del registro, y opcionalmente esta versión (ADR-068) */
  promptName?: string;
  promptVersion?: number;
  /** dónde se busca `text`; por defecto en cualquier contenido capturado */
  searchIn?: SearchScope;
  /** filtros sobre cifras de la conversación (todos a la vez) */
  metricFilters?: ConversationMetricFilter[];
  /** por defecto, la más reciente primero */
  sort?: ConversationSort;
  order?: "asc" | "desc";
  limit: number;
  cursor?: ConversationCursor;
}

export interface SpanListQuery extends TimeRange {
  scope: TenantScope;
  /** tipo de paso (`memtrace.step_type`; los spans de GenAI sin él se clasifican por su operación) */
  kind?: string;
  model?: string;
  status?: "ok" | "error";
  /** texto contenido en la entrada o salida capturadas (sin distinguir mayúsculas) */
  text?: string;
  conversationId?: string;
  revision?: string;
  /** solo los spans que usaron este prompt del registro, y opcionalmente esta versión (ADR-068) */
  promptName?: string;
  promptVersion?: number;
  limit: number;
  cursor?: SpanCursor;
}

export interface TraceSpans {
  spans: Span[];
  truncated: boolean;
}

/**
 * Único punto de acceso al almacén (roadmap, pieza 4). Devuelve objetos de dominio planos:
 * el SQL, el esquema y el particionado no salen de la implementación.
 * Lanza `RepositoryUnavailableError` si el almacén no responde.
 */
export interface TraceRepository {
  listTraces(query: TraceListQuery): Promise<Page<TraceSummary>>;
  /** null si la traza no existe; con más de `maxSpans` spans devuelve los primeros y `truncated: true` */
  getTraceSpans(scope: TenantScope, traceId: string, maxSpans: number): Promise<TraceSpans | null>;
  /** spans de varias trazas en una sola consulta, agrupados por traceId; cada grupo se trunca a `maxSpansPerTrace` */
  getTraceSpansForTraces(scope: TenantScope, traceIds: string[], maxSpansPerTrace: number): Promise<Map<string, TraceSpans>>;
  /** latencia y tokens por modelo de varias trazas en una sola consulta; las trazas que no existen (aún, o ya expiradas) no aparecen */
  getTraceStatsForTraces(scope: TenantScope, traceIds: string[]): Promise<Map<string, TraceStats>>;
  /** entrada capturada (mensajes en crudo) de la primera llamada al modelo de cada traza; las trazas sin contenido no aparecen */
  getTraceInputs(scope: TenantScope, traceIds: string[]): Promise<Map<string, string>>;
  /** serie temporal *dispersa* (solo buckets con datos); el servicio la rellena */
  getOverview(query: MetricsQuery): Promise<MetricsOverview>;
  /** Tools, servidores MCP y agentes nombrados por los spans del rango (ADR-053). */
  getConnectionSpans(query: TimeRange & { scope: TenantScope }): Promise<ConnectionSpans[]>;
  listServices(range: TimeRange, scopes: TenantScope[]): Promise<string[]>;
  /** Versiones del código (commits) vistas en el rango, la más reciente primero, con cuántas trazas generó cada una (ADR-065). */
  listRevisions(range: TimeRange & { scope: TenantScope }): Promise<RevisionSummary[]>;
  /** Sandboxes que el harness reportó en el rango, el de señal más reciente primero (solo lo reportado: MemTrace no ve el contenedor). */
  listSandboxes(query: SandboxListQuery): Promise<SandboxPage>;
  /** Un sandbox y lo que el harness hizo en él, en orden cronológico; null si no hay señales suyas en el rango. */
  getSandbox(scope: TenantScope, id: string, range: TimeRange, limit: number): Promise<{ summary: SandboxSummary; activity: SandboxActivity[]; truncated: boolean } | null>;
  /** tokens totales por servicio (= experimento) en el rango, para la comparativa de coste entre agentes */
  getUsageByServices(scopes: TenantScope[], range: TimeRange): Promise<ServiceUsage[]>;
  /** conversaciones con algún turno iniciado en el rango; sus cifras cubren toda su historia retenida */
  listConversations(query: ConversationListQuery): Promise<Page<ConversationSummary, ConversationCursor>>;
  /** Primer mensaje y tokens por modelo de esas conversaciones, para el título y el coste (ADR-049). Las que no existen no aparecen. */
  getConversationUsage(scope: TenantScope, ids: string[], toMs: number): Promise<Map<string, ConversationUsage>>;
  /** Ids de las trazas (turnos) de esas conversaciones, para cruzarlas con las valoraciones humanas. Las que no existen no aparecen. */
  getConversationTraceIds(scope: TenantScope, ids: string[], toMs: number): Promise<Map<string, string[]>>;
  /** null si no existe; `range` acota la búsqueda (la retención) */
  getConversation(scope: TenantScope, conversationId: string, range: TimeRange): Promise<ConversationSummary | null>;
  /** spans de LLM de la conversación con su contenido capturado, cronológicos; hasta `maxSpans` (+ `truncated`) */
  getConversationMessages(scope: TenantScope, conversationId: string, range: TimeRange, maxSpans: number): Promise<{ records: ChatSpanRecord[]; truncated: boolean }>;
  /** spans sueltos, los más recientes primero; el contenido llega crudo y el servicio lo resume */
  listSpans(query: SpanListQuery): Promise<Page<SpanRecord, SpanCursor>>;
  /** catálogo de precios vigente (ADR-025), un modelo por fila */
  getModelPricing(): Promise<ModelPricing[]>;
  /** puntuaciones de calidad vigentes (ADR-025, ampliación): catálogo público de Arena, una entrada por fila */
  getModelQuality(): Promise<ArenaModel[]>;
  /** el cruce de precios con el ranking ya calculado; vacío hasta que corra el job */
  getModelMatches(): Promise<ModelMatch[]>;
  /** `gen_ai.request.model` distintos con alguna llamada en el rango, **solo** de los experimentos dados (los que la persona gestiona) */
  /** Tokens de entrada y salida de las llamadas de chat por modelo pedido, en el rango y solo de esos experimentos. */
  getModelUsage(scopes: TenantScope[], range: TimeRange): Promise<TokenUsage[]>;
  listModelsInUse(scopes: TenantScope[], range: TimeRange): Promise<string[]>;

  /** `memtrace.step_type` distintos vistos en el rango, con conteo — alimenta el selector de tipo de paso (ADR-027) */
  getStepKinds(range: TimeRange & { scope: TenantScope }): Promise<StepKindCount[]>;
  /** Hora (ms) del span más reciente de la última hora, o `null` si no hay: barato, lo usa el feed en vivo (ADR-109). */
  latestSpanMs(scope: TenantScope, sinceMs: number): Promise<number | null>;
  /** valores distintos de un atributo, acotados a los step types dados — alimenta filtro/agrupación dinámicos (ADR-027) */
  getAttributeValues(query: TimeRange & { scope: TenantScope; stepTypes: string[]; attribute: string }): Promise<AttributeValueCount[]>;
  /** claves de atributo vistas en los step types dados — alimenta los selectores de "group by"/"filter by" (ADR-030) */
  getAttributeKeys(query: TimeRange & { scope: TenantScope; stepTypes: string[] }): Promise<AttributeKeyCount[]>;
  /** calcula un gráfico custom (ADR-027); la forma de la consulta es un enum cerrado, nunca SQL del usuario */
  getCustomMetric(query: CustomMetricQuery): Promise<CustomMetricResult>;

  /** spans fallidos más profundos (los que no tienen un hijo fallido) agrupados por señal técnica, más los totales del rango (ADR-066) */
  listErrorGroups(query: TimeRange & { scope: TenantScope; stored?: boolean }): Promise<ErrorGroupsResult>;
  /** Última pasada de descubrimiento de Mem dentro del rango, ya aislada por tenant. */
  getMemPatterns(query: TimeRange & { scope: TenantScope }): Promise<MemPatterns>;
  getMemReadiness(query: TimeRange & { scope: TenantScope }): Promise<MemReadiness>;

  ping(): Promise<void>;
}
