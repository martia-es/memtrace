/** Contra un ClickHouse real. Opt-in: `npm run test:integration`. Las cifras de uso de las alertas de picos (ADR-086). */
import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { configFromEnv, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";

const enabled = Boolean(process.env.CLICKHOUSE_INTEGRATION);
const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };
const SERVICE = `it-usage-${randomBytes(4).toString("hex")}`;
const scope = { serviceName: SERVICE, experimentId: `exp-${SERVICE}` };
const id = (n = 16) => randomBytes(n).toString("hex");
const ts = (ms: number) => new Date(ms).toISOString().replace("T", " ").replace("Z", "000000");

describe.skipIf(!enabled)("usage of an agent", () => {
  let writer: ClickHouseClient;
  let repository: ClickHouseTraceRepository;
  const at = Date.now() - 600_000;

  beforeAll(async () => {
    writer = createClient({ url: config.url, username: "default", password: config.password, database: config.database });
    repository = new ClickHouseTraceRepository(createReadOnlyClient({ ...config, username: "default", password: config.password }), config.database, 4);
    // dos peticiones: una con 1 llamada al modelo y otra con 3
    const values = [1, 3].flatMap((calls) => {
      const traceId = id();
      const root = id(8);
      const base = { TraceId: traceId, ServiceName: SERVICE, ExperimentId: scope.experimentId, Duration: 1_000_000, StatusCode: "STATUS_CODE_OK", Timestamp: ts(at) };
      const chat = { "gen_ai.operation.name": "chat", "gen_ai.request.model": "m", "gen_ai.usage.input_tokens": "100", "gen_ai.usage.output_tokens": "10" };
      return [
        { ...base, SpanId: root, ParentSpanId: "", SpanName: "agent", SpanAttributes: {} },
        ...Array.from({ length: calls }, () => ({ ...base, SpanId: id(8), ParentSpanId: root, SpanName: "chat", SpanAttributes: chat })),
      ];
    });
    await writer.insert({ table: `${config.database}.otel_traces`, format: "JSONEachRow", values });
  });

  afterAll(async () => {
    await writer.close();
  });

  it("counts tokens, calls, requests and the busiest request", async () => {
    const usage = await repository.getUsage({ scope, fromMs: at - 1000, toMs: at + 1000 });
    expect(usage).toMatchObject({ tokens: 440, modelCalls: 4, requests: 2, maxCallsPerRequest: 3, firstMs: at });
  });

  it("is empty outside the range", async () => {
    const usage = await repository.getUsage({ scope, fromMs: at + 1000, toMs: at + 2000 });
    expect(usage).toEqual({ tokens: 0, modelCalls: 0, requests: 0, costUsd: 0, maxCallsPerRequest: 0, firstMs: null });
  });
});
