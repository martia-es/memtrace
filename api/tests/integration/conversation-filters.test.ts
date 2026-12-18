/**
 * Contra un ClickHouse real. Opt-in: `npm run test:integration`.
 * Filtros por cifras (latencia, tokens, coste, errores), orden con cursor y ámbito de búsqueda del listado de conversaciones.
 * Inserta tres conversaciones sintéticas con un servicio único y las borra al terminar.
 */
import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { configFromEnv, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import type { TenantScope } from "@/domain/tenant";

const enabled = Boolean(process.env.CLICKHOUSE_INTEGRATION);
const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };

const SERVICE = `it-cf-${randomBytes(4).toString("hex")}`;
const scope: TenantScope = { experimentId: `exp-${SERVICE}`, serviceName: SERVICE };
const hex8 = () => randomBytes(8).toString("hex");
const T0 = Date.now() - 10 * 60_000;
const ts = (offsetMs: number) => new Date(T0 + offsetMs).toISOString().replace("T", " ").replace("Z", "000");

interface Conv { id: string; offsetMs: number; durationS: number; tokens: number; cost: number; failed?: boolean; input: string; output: string }
const CONVS: Conv[] = [
  { id: `${SERVICE}-a`, offsetMs: 1_000, durationS: 1, tokens: 100, cost: 0.001, input: "what is the weather in Madrid", output: "sunny" },
  { id: `${SERVICE}-b`, offsetMs: 2_000, durationS: 8, tokens: 500, cost: 0.02, failed: true, input: "refund my order", output: "i cannot do that" },
  { id: `${SERVICE}-c`, offsetMs: 3_000, durationS: 3, tokens: 300, cost: 0.005, input: "tell me a joke", output: "refund jokes are not funny" },
];

describe.skipIf(!enabled)("conversation filters, sort and search scope (integration)", () => {
  let writer: ClickHouseClient;
  let repo: ClickHouseTraceRepository;
  const range = { fromMs: T0 - 30 * 60_000, toMs: Date.now() + 60_000 };
  const traces = CONVS.map(() => randomBytes(16).toString("hex"));
  const ids = (page: { items: { conversationId: string }[] }) => page.items.map((c) => c.conversationId.replace(`${SERVICE}-`, ""));
  const list = (extra: Record<string, unknown> = {}) => repo.listConversations({ ...range, scope, limit: 10, ...extra });

  beforeAll(async () => {
    writer = createClient({ url: config.url, username: config.username, password: config.password, database: config.database });
    repo = new ClickHouseTraceRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries);
    const values = CONVS.flatMap((c, i) => {
      const root = hex8();
      const base = { ServiceName: SERVICE, TraceId: traces[i]!, SpanKind: "SPAN_KIND_INTERNAL", ResourceAttributes: { "memtrace.experiment_id": scope.experimentId }, "Events.Timestamp": [], "Events.Name": [], "Events.Attributes": [] };
      const conv = { "gen_ai.conversation.id": c.id };
      return [
        { ...base, Timestamp: ts(c.offsetMs), SpanId: root, ParentSpanId: "", SpanName: "turno", SpanAttributes: { ...conv, "gen_ai.operation.name": "invoke_agent" }, Duration: c.durationS * 1e9, StatusCode: c.failed ? "STATUS_CODE_ERROR" : "STATUS_CODE_OK", StatusMessage: c.failed ? "model timeout" : "" },
        { ...base, Timestamp: ts(c.offsetMs + 10), SpanId: hex8(), ParentSpanId: root, SpanName: "chat", SpanAttributes: { ...conv, "gen_ai.operation.name": "chat", "gen_ai.usage.input_tokens": String(c.tokens - 10), "gen_ai.usage.output_tokens": "10", "gen_ai.input.messages": c.input, "gen_ai.output.messages": c.output }, CostUsd: c.cost, Duration: 5e8, StatusCode: "STATUS_CODE_OK", StatusMessage: "" },
      ];
    });
    await writer.insert({ table: `${config.database}.otel_traces`, format: "JSONEachRow", clickhouse_settings: { date_time_input_format: "best_effort" }, values });
  });

  afterAll(async () => {
    await writer.command({ query: `ALTER TABLE ${config.database}.otel_traces DELETE WHERE ServiceName = {s:String}`, query_params: { s: SERVICE }, clickhouse_settings: { mutations_sync: "1" } });
    await writer.command({ query: `ALTER TABLE ${config.database}.otel_traces_trace_id_ts DELETE WHERE TraceId IN {ids:Array(String)}`, query_params: { ids: traces }, clickhouse_settings: { mutations_sync: "1" } });
    await writer.close();
  });

  it("lists the most recent first by default", async () => {
    expect(ids(await list())).toEqual(["c", "b", "a"]);
    expect(ids(await list({ order: "asc" }))).toEqual(["a", "b", "c"]);
  });

  it("filters by latency, tokens, cost and errors, all at once", async () => {
    expect(ids(await list({ metricFilters: [{ field: "latency", op: "gt", value: 2500 }] }))).toEqual(["c", "b"]);
    expect(ids(await list({ metricFilters: [{ field: "tokens", op: "lte", value: 300 }] }))).toEqual(["c", "a"]);
    expect(ids(await list({ metricFilters: [{ field: "cost", op: "gte", value: 0.005 }, { field: "latency", op: "lt", value: 5000 }] }))).toEqual(["c"]);
    expect(ids(await list({ metricFilters: [{ field: "errors", op: "eq", value: 1 }] }))).toEqual(["b"]);
    expect(ids(await list({ metricFilters: [{ field: "turns", op: "neq", value: 1 }] }))).toEqual([]);
  });

  it("sorts by a figure in both directions and pages with a cursor that keeps the sort value", async () => {
    expect(ids(await list({ sort: "latency", order: "desc" }))).toEqual(["b", "c", "a"]);
    expect(ids(await list({ sort: "cost", order: "asc" }))).toEqual(["a", "c", "b"]);
    const first = await list({ sort: "tokens", order: "desc", limit: 2 });
    expect(ids(first)).toEqual(["b", "c"]);
    expect(first.nextCursor).toMatchObject({ sortValue: 300 });
    const second = await list({ sort: "tokens", order: "desc", limit: 2, cursor: first.nextCursor! });
    expect(ids(second)).toEqual(["a"]);
    expect(second.nextCursor).toBeNull();
  });

  it("pages recent-first with a filter active", async () => {
    const first = await list({ metricFilters: [{ field: "tokens", op: "gte", value: 100 }], limit: 2 });
    expect(ids(first)).toEqual(["c", "b"]);
    const second = await list({ metricFilters: [{ field: "tokens", op: "gte", value: 100 }], limit: 2, cursor: first.nextCursor! });
    expect(ids(second)).toEqual(["a"]);
  });

  it("limits the text search to the chosen scope", async () => {
    expect(ids(await list({ text: "refund" }))).toEqual(["c", "b"]);
    expect(ids(await list({ text: "refund", searchIn: "input" }))).toEqual(["b"]);
    expect(ids(await list({ text: "refund", searchIn: "output" }))).toEqual(["c"]);
    expect(ids(await list({ text: "timeout", searchIn: "error" }))).toEqual(["b"]);
    expect(ids(await list({ text: "timeout", searchIn: "input" }))).toEqual([]);
  });
});
