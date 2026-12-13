/**
 * Contra el ClickHouse real. Opt-in: `npm run test:integration`. Los totales por hora (ADR-106) tienen que dar las mismas cifras
 * que el cálculo sobre los spans: con reenvíos, fallos propagados, spans que llegan tarde y tras una purga.
 */
import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { configFromEnv, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import { ClickHouseTracePurger } from "@/adapters/outbound/clickhouse/clickhouse-trace-purger";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { OverviewRollup } from "@/adapters/outbound/clickhouse/overview-rollup";

const enabled = Boolean(process.env.CLICKHOUSE_INTEGRATION);
const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };
const SERVICE = `it-totals-${randomBytes(4).toString("hex")}`;
const scope = { serviceName: SERVICE, experimentId: `exp-${SERVICE}` };
const HOUR = 3_600_000;
const id = (n = 16) => randomBytes(n).toString("hex");
const ts = (ms: number) => new Date(ms).toISOString().replace("T", " ").replace("Z", "000000");

describe.skipIf(!enabled)("hourly totals for Overview and Errors (ADR-106)", () => {
  let writer: ClickHouseClient;
  let reader: ClickHouseClient;
  let repository: ClickHouseTraceRepository;
  let rollup: OverviewRollup;
  const now = Date.now();
  const from = now - 90 * HOUR + 17 * 60_000; // a media hora: los extremos se calculan en vivo
  const range = { fromMs: from, toMs: now, scope };

  /** Una traza: raíz, llamada al modelo y tool. Las que fallan, fallan en la tool y el error sube a la raíz. */
  const trace = (at: number, i: number) => {
    const traceId = id();
    const root = id(8);
    const failed = i % 4 === 0;
    const base = { TraceId: traceId, ServiceName: SERVICE, ExperimentId: scope.experimentId, Duration: (i === 7 ? 40_000 : 100 + ((i * 37) % 90)) * 1_000_000 };
    const conversation = { "memtrace.conversation.id": `c${i % 7}`, "gen_ai.conversation.id": `c${i % 7}` };
    return [
      { ...base, SpanId: root, ParentSpanId: "", Timestamp: ts(at), SpanName: "agent", StatusCode: failed ? "STATUS_CODE_ERROR" : "STATUS_CODE_OK", SpanAttributes: conversation },
      {
        ...base, SpanId: id(8), ParentSpanId: root, Timestamp: ts(at + 1000), SpanName: "chat", StatusCode: "STATUS_CODE_OK",
        SpanAttributes: { ...conversation, "gen_ai.operation.name": "chat", "gen_ai.request.model": i % 2 ? "gpt-4o" : "unknown-model", "gen_ai.usage.input_tokens": String(100 + i), "gen_ai.usage.output_tokens": "10" },
      },
      {
        ...base, SpanId: id(8), ParentSpanId: root, Timestamp: ts(at + 2000), SpanName: "execute_tool search", StatusCode: failed ? "STATUS_CODE_ERROR" : "STATUS_CODE_OK",
        StatusMessage: failed ? "boom" : "", SpanAttributes: { ...conversation, "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "search" },
        "Events.Timestamp": failed ? [ts(at + 2000)] : [], "Events.Name": failed ? ["exception"] : [], "Events.Attributes": failed ? [{ "exception.type": "TimeoutError", "exception.message": "slow" }] : [],
      },
    ];
  };
  const insert = (values: object[]) => writer.insert({ table: `${config.database}.otel_traces`, format: "JSONEachRow", values });

  /** Las cifras guardadas y las calculadas sobre los spans, con los mismos puntos de gráfica. */
  const both = async () => {
    const query = { ...range, bucketSeconds: 7200 };
    const sorted = <T>(items: T[]) => [...items].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const read = async (stored: boolean) => {
      const overview = await repository.getOverview({ ...query, stored });
      const errors = await repository.listErrorGroups({ ...range, stored });
      return { ...overview, byModel: sorted(overview.byModel), byTool: sorted(overview.byTool), byTopic: sorted(overview.byTopic), errors: { ...errors, groups: sorted(errors.groups) } };
    };
    return { raw: await read(false), stored: await read(true) };
  };
  const expectSame = async () => {
    const { raw, stored } = await both();
    expect(stored.totals.costUsd).toBeCloseTo(raw.totals.costUsd, 9);
    const money = <T extends { costUsd: number | null }>(items: T[]) => items.map((m) => ({ ...m, costUsd: m.costUsd === null ? null : Number(m.costUsd.toFixed(9)) }));
    expect({ ...stored, totals: { ...stored.totals, costUsd: 0 }, byModel: money(stored.byModel) }).toEqual({ ...raw, totals: { ...raw.totals, costUsd: 0 }, byModel: money(raw.byModel) });
    return raw;
  };
  const storedRows = async () => {
    const r = await writer.query({ query: `SELECT count() AS n FROM ${config.database}.overview_hours WHERE ServiceName = '${SERVICE}'`, format: "JSONEachRow" });
    return Number((await r.json<{ n: string }>())[0]!.n);
  };

  /** Horas cerradas de este inquilino que aún habría que calcular en vivo (otros ficheros de prueba insertan a la vez). */
  const pendingHours = async () => {
    const r = await writer.query({
      query: `SELECT count() AS n
        FROM (SELECT Hour, max(MarkedAt) AS marked FROM ${config.database}.overview_dirty_hours WHERE ServiceName = '${SERVICE}' GROUP BY Hour) AS d
        LEFT JOIN (SELECT Hour, max(ComputedAt) AS computed FROM ${config.database}.overview_hours WHERE ServiceName = '${SERVICE}' AND Dim = 'total' GROUP BY Hour) AS c USING (Hour)
        WHERE d.marked >= c.computed AND d.Hour + 3600 <= now()`,
      format: "JSONEachRow",
    });
    return Number((await r.json<{ n: string }>())[0]!.n);
  };

  beforeAll(async () => {
    writer = createClient({ url: config.url, username: config.username, password: config.password, database: config.database });
    reader = createReadOnlyClient(config);
    repository = new ClickHouseTraceRepository(reader, config.database);
    rollup = new OverviewRollup(writer, config.database, 0);
    const spans = Array.from({ length: 120 }, (_, i) => trace(now - 89 * HOUR + i * 44 * 60_000, i)).flat();
    await insert(spans);
    await insert(spans.slice(0, 60)); // entrega al menos una vez: los mismos spans otra vez
    const chats = spans.filter((s) => s.SpanName === "chat").slice(0, 30);
    await writer.insert({
      table: `${config.database}.span_topics`,
      format: "JSONEachRow",
      values: chats.map((s, i) => ({ TraceId: s.TraceId, SpanId: s.SpanId, Topic: i % 3 ? "billing" : "weather", Confidence: 0.5, ModelVersion: "v", ExtractedAt: ts(now).slice(0, 23) })),
    });
  }, 60_000);

  afterAll(async () => {
    await writer.close();
    await reader.close();
  });

  it("gives the same figures before and after the hours are stored", async () => {
    await expectSame(); // aún nada guardado: todo en vivo
    await rollup.run();
    expect(await storedRows()).toBeGreaterThan(80);
    expect(await pendingHours()).toBe(0); // no queda ninguna pendiente: la comparación lee lo guardado
    const raw = await expectSame();
    expect(raw.totals.traces).toBe(120);
    expect(raw.byTopic.length).toBe(2);
    expect(raw.errors.groups.map((g) => g.kind)).toEqual(["tool"]);
  }, 120_000);

  it("shows a late span of a stored hour at once, and after recomputing it", async () => {
    await insert(trace(now - 50 * HOUR, 4));
    expect((await expectSame()).totals.traces).toBe(121);
    await rollup.run();
    await expectSame();
  }, 120_000);

  it("drops purged hours from the totals", async () => {
    await new ClickHouseTracePurger(writer, config.database).purge(scope, new Date(now - 40 * HOUR - 20 * 60_000));
    const raw = await expectSame();
    expect(raw.totals.traces).toBeLessThan(121);
    await rollup.run();
    await expectSame();
  }, 120_000);
});
