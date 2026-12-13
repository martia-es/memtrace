/**
 * SQL de los totales por hora (ADR-106). La misma consulta por desglose sirve para que el job los guarde y para calcular en
 * vivo las horas que aún no están guardadas, así que ambas mitades no pueden divergir.
 */
export const HOUR_MS = 3_600_000;

export type OverviewDim = "total" | "model" | "tool" | "topic" | "error";

export const OVERVIEW_COLUMNS = "Hour, Dim, Key, ComputedAt, N, Errs, SpanN, InTok, OutTok, TotTok, Cost, ConfSum, Mcp, FirstMs, LastMs, Latency, TraceSet, ConvSet, FailedTraceSet, FailedConvSet";

const ERR = "StatusCode = 'STATUS_CODE_ERROR'";
const CHAT = "Operation = 'chat'";
const KIND = "multiIf(StepType != '', StepType, Operation = 'chat', 'llm', Operation = 'execute_tool', 'tool', 'unknown')";
const exceptionAttr = (key: string) => `arrayElement(arrayMap(a -> a['${key}'], \`Events.Attributes\`), indexOf(\`Events.Name\`, 'exception'))`;

const quantiles = (value: string, cond: string) => `quantilesTDigestIfState(0.5, 0.95, 0.99)(${value}, ${cond})`;
const uniq = (column: string, cond: string) => `uniqExactIfState(cityHash64(${column}), ${cond})`;
const NO_LATENCY = quantiles("toUInt64(0)", "0");
const NO_SET = "uniqExactIfState(toUInt64(0), 0)";

interface Measures {
  N: string;
  Errs?: string;
  SpanN?: string;
  InTok?: string;
  OutTok?: string;
  TotTok?: string;
  Cost?: string;
  ConfSum?: string;
  Mcp?: string;
  FirstMs?: string;
  LastMs?: string;
  Latency?: string;
  TraceSet?: string;
  ConvSet?: string;
  FailedTraceSet?: string;
  FailedConvSet?: string;
}

function select(dim: OverviewDim, hour: string, key: string, computedAt: string, m: Measures): string {
  return `SELECT ${hour} AS Hour, '${dim}' AS Dim, ${key} AS Key, ${computedAt} AS ComputedAt,
    ${m.N} AS N, ${m.Errs ?? "toUInt64(0)"} AS Errs, ${m.SpanN ?? "toUInt64(0)"} AS SpanN, ${m.InTok ?? "toUInt64(0)"} AS InTok,
    ${m.OutTok ?? "toUInt64(0)"} AS OutTok, ${m.TotTok ?? "toUInt64(0)"} AS TotTok, ${m.Cost ?? "CAST(NULL, 'Nullable(Float64)')"} AS Cost,
    ${m.ConfSum ?? "toFloat64(0)"} AS ConfSum, ${m.Mcp ?? "''"} AS Mcp, ${m.FirstMs ?? "toInt64(0)"} AS FirstMs, ${m.LastMs ?? "toInt64(0)"} AS LastMs,
    ${m.Latency ?? NO_LATENCY} AS Latency, ${m.TraceSet ?? NO_SET} AS TraceSet, ${m.ConvSet ?? NO_SET} AS ConvSet,
    ${m.FailedTraceSet ?? NO_SET} AS FailedTraceSet, ${m.FailedConvSet ?? NO_SET} AS FailedConvSet`;
}

export interface DimSource {
  /** `memtrace.otel_traces` y `memtrace.span_topics` */
  spans: string;
  topics: string;
  /** predicado de inquilino y de fechas de los spans que se agregan */
  where: string;
  /** el mismo, con la ventana ampliada, para buscar los hijos que también fallaron */
  childWhere: string;
  computedAt: string;
  /** hora fija (el job, una hora cada vez); sin ella se agrupa por la hora de cada span */
  hour?: string;
}

export function dimSql(dim: OverviewDim, s: DimSource): string {
  const hour = s.hour ?? "toStartOfHour(toDateTime(Timestamp))";
  const from = `FROM ${s.spans} WHERE ${s.where}`;
  switch (dim) {
    case "total": {
      const root = "ParentSpanId = ''";
      const sql = `${select(dim, hour, "CAST([], 'Array(String)')", s.computedAt, {
        N: `countIf(${root})`,
        Errs: `countIf(${root} AND ${ERR})`,
        SpanN: "count()",
        InTok: `sumIf(InputTokens, ${CHAT})`,
        OutTok: `sumIf(OutputTokens, ${CHAT})`,
        TotTok: `sumIf(TotalTokens, ${CHAT})`,
        Cost: `sumIf(CostUsd, ${CHAT})`,
        Latency: quantiles("Duration", root),
        TraceSet: uniq("TraceId", "1"),
        ConvSet: uniq("ConversationId", "ConversationId != ''"),
        FailedTraceSet: uniq("TraceId", ERR),
        FailedConvSet: uniq("ConversationId", `${ERR} AND ConversationId != ''`),
      })} ${from}`;
      // con la hora fija no se agrupa: así sale una fila aunque la hora se haya quedado sin spans, y deja de estar pendiente
      return s.hour ? sql : `${sql} GROUP BY Hour`;
    }
    case "model":
      return `${select(dim, hour, "[toString(RequestModel)]", s.computedAt, {
        N: "count()",
        InTok: "sum(InputTokens)",
        OutTok: "sum(OutputTokens)",
        Cost: "sum(CostUsd)",
        Latency: quantiles("Duration", "1"),
      })} ${from} AND ${CHAT} GROUP BY Hour, Key`;
    case "tool":
      return `${select(dim, hour, "[if(ToolName != '', toString(ToolName), toString(SpanName))]", s.computedAt, {
        N: "count()",
        Errs: `countIf(${ERR})`,
        Mcp: "anyIf(toString(McpServer), McpServer != '')",
        Latency: quantiles("Duration", "1"),
      })} ${from} AND Operation = 'execute_tool' GROUP BY Hour, Key`;
    case "topic":
      return `${select(dim, s.hour ?? "toStartOfHour(toDateTime(t.Timestamp))", "[toString(st.Topic)]", s.computedAt, {
        N: "count()",
        ConfSum: "sum(st.Confidence)",
      })} FROM (SELECT TraceId, SpanId, Timestamp ${from}) AS t
        INNER JOIN (SELECT TraceId, SpanId, Topic, Confidence FROM ${s.topics} FINAL WHERE (TraceId, SpanId) IN (SELECT TraceId, SpanId ${from})) AS st
        ON st.TraceId = t.TraceId AND st.SpanId = t.SpanId GROUP BY Hour, Key`;
    case "error": {
      const key = `[toString(${KIND}), toString(multiIf(ToolName != '', ToolName, RequestModel != '', RequestModel, SpanName)), substring(StatusMessage, 1, 300), ${exceptionAttr("exception.type")}, substring(${exceptionAttr("exception.message")}, 1, 300)]`;
      // solo el fallo más profundo: un span cuyo hijo también falla es una propagación del mismo error
      return `${select(dim, hour, key, s.computedAt, {
        N: "count()",
        FirstMs: "toUnixTimestamp64Milli(min(Timestamp))",
        LastMs: "toUnixTimestamp64Milli(max(Timestamp))",
        TraceSet: uniq("TraceId", "1"),
        ConvSet: uniq("ConversationId", "ConversationId != ''"),
      })} ${from} AND ${ERR} AND (TraceId, SpanId) NOT IN (SELECT TraceId, ParentSpanId FROM ${s.spans} WHERE ${s.childWhere} AND ${ERR} AND ParentSpanId != '')
        GROUP BY Hour, Key`;
    }
  }
}

export interface Interval {
  fromMs: number;
  toMs: number;
}

export interface OverviewPlan {
  /** horas completas que se leen de `overview_hours`: [firstHourMs, endHourMs) menos las pendientes */
  firstHourMs: number;
  endHourMs: number;
  dirtyHoursMs: number[];
  /** el resto del rango, que se calcula sobre los spans */
  live: Interval[];
}

/** Las horas que se pueden leer guardadas: completas dentro del rango y ya terminadas. */
export function closedHours(fromMs: number, toMs: number, nowMs: number): { firstHourMs: number; endHourMs: number } {
  const firstHourMs = Math.ceil(fromMs / HOUR_MS) * HOUR_MS;
  return { firstHourMs, endHourMs: Math.max(firstHourMs, Math.floor(Math.min(toMs, nowMs) / HOUR_MS) * HOUR_MS) };
}

export function planOverview(fromMs: number, toMs: number, nowMs: number, dirtyHoursMs: number[]): OverviewPlan {
  const { firstHourMs, endHourMs } = closedHours(fromMs, toMs, nowMs);
  const dirty = [...new Set(dirtyHoursMs)].filter((h) => h >= firstHourMs && h < endHourMs).sort((a, b) => a - b);
  const live: Interval[] = [];
  const add = (from: number, to: number) => {
    if (to <= from) return;
    const last = live[live.length - 1];
    if (last && last.toMs >= from) last.toMs = Math.max(last.toMs, to);
    else live.push({ fromMs: from, toMs: to });
  };
  add(fromMs, Math.min(firstHourMs, toMs));
  for (const h of dirty) add(h, h + HOUR_MS);
  add(Math.max(endHourMs, fromMs), toMs);
  return { firstHourMs, endHourMs, dirtyHoursMs: dirty, live };
}
