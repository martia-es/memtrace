/**
 * Contra el ClickHouse real (`make up`). Opt-in: `npm run test:integration`.
 * Harnesses: la columna Harness (migración 024), Revision con los dos nombres OTel y los sandboxes (migración 025).
 * Inserta trazas sintéticas con un servicio único y las borra al terminar.
 */
import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { configFromEnv, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import type { TenantScope } from "@/domain/tenant";

const enabled = Boolean(process.env.CLICKHOUSE_INTEGRATION);
const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };

const SERVICE = `it-h-${randomBytes(4).toString("hex")}`; // trae atributos weldon.*: es un harness
const PLAIN = `it-p-${randomBytes(4).toString("hex")}`; // un agente normal
const SBX = `weldon-${randomBytes(4).toString("hex")}-t-0007`;
const CONV = `${SERVICE}-c1`;
const hex8 = () => randomBytes(8).toString("hex");
const T0 = Date.now() - 10 * 60_000;
const ts = (offsetMs: number) => new Date(T0 + offsetMs).toISOString().replace("T", " ").replace("Z", "000");
const sc = (service: string): TenantScope => ({ experimentId: `exp-${service}`, serviceName: service });

interface Row { trace: string; service: string; name: string; offsetMs: number; parent?: string; spanId?: string; attrs?: Record<string, string>; resource?: Record<string, string> }
const toRow = (r: Row) => ({
  Timestamp: ts(r.offsetMs), TraceId: r.trace, SpanId: r.spanId ?? hex8(), ParentSpanId: r.parent ?? "", SpanName: r.name, SpanKind: "SPAN_KIND_INTERNAL",
  ServiceName: r.service, SpanAttributes: r.attrs ?? {}, ResourceAttributes: { "memtrace.experiment_id": sc(r.service).experimentId, ...(r.resource ?? {}) },
  Duration: 1e8, StatusCode: "STATUS_CODE_OK", StatusMessage: "", "Events.Timestamp": [], "Events.Name": [], "Events.Attributes": [],
});

describe.skipIf(!enabled)("harness columns and sandboxes (integration)", () => {
  let writer: ClickHouseClient;
  let repo: ClickHouseTraceRepository;
  const range = { fromMs: T0 - 30 * 60_000, toMs: Date.now() + 60_000 };
  const T1 = randomBytes(16).toString("hex");
  const T2 = randomBytes(16).toString("hex");
  const T3 = randomBytes(16).toString("hex");

  beforeAll(async () => {
    writer = createClient({ url: config.url, username: config.username, password: config.password, database: config.database });
    repo = new ClickHouseTraceRepository(createReadOnlyClient(config), config.database, config.maxConcurrentQueries);
    const root = hex8();
    const conv = { "gen_ai.conversation.id": CONV };
    await writer.insert({
      table: `${config.database}.otel_traces`,
      format: "JSONEachRow",
      clickhouse_settings: { date_time_input_format: "best_effort" },
      values: ([
        // fuera de un turno: el ciclo de vida del sandbox
        { trace: T3, service: SERVICE, name: "sandbox created", offsetMs: 0, attrs: { "weldon.sandbox.event": "created", "container.name": SBX, "container.id": "abc123def456", "container.image.name": "weldon-img", "weldon.task.id": "T-0007" } },
        { trace: T1, service: SERVICE, spanId: root, name: "turno", offsetMs: 1000, attrs: { ...conv, "gen_ai.operation.name": "invoke_agent" }, resource: { "vcs.ref.head.revision": "c".repeat(40) } },
        { trace: T1, service: SERVICE, parent: root, name: "bash", offsetMs: 1100, attrs: { ...conv, "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "bash", "gen_ai.tool.call.arguments": '{"command":"npm test"}', "gen_ai.tool.call.result": "all passed", "process.exit.code": "0", "container.name": SBX, "weldon.sandbox.network": "setup", "weldon.task.id": "T-0007" } },
        { trace: T1, service: SERVICE, parent: root, name: "bash", offsetMs: 1200, attrs: { ...conv, "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "bash", "weldon.sandbox.denied": "true", "container.name": SBX, "weldon.sandbox.network": "none" } },
        { trace: T3, service: SERVICE, name: "sandbox stopped", offsetMs: 5000, attrs: { "weldon.sandbox.event": "stopped", "container.name": SBX } },
        // un agente normal: no es un harness
        { trace: T2, service: PLAIN, name: "turno", offsetMs: 2000, attrs: { "gen_ai.conversation.id": `${PLAIN}-c`, "gen_ai.operation.name": "invoke_agent" }, resource: { "vcs.repository.ref.revision": "d".repeat(40) } },
      ] as Row[]).map(toRow),
    });
  });

  afterAll(async () => {
    for (const s of [SERVICE, PLAIN]) await writer.command({ query: `ALTER TABLE ${config.database}.otel_traces DELETE WHERE ServiceName = {s:String}`, query_params: { s }, clickhouse_settings: { mutations_sync: "1" } });
    await writer.command({ query: `ALTER TABLE ${config.database}.otel_traces_trace_id_ts DELETE WHERE TraceId IN {ids:Array(String)}`, query_params: { ids: [T1, T2, T3] }, clickhouse_settings: { mutations_sync: "1" } });
    await writer.close();
  });

  it("marks the conversation of a harness and filters by it, leaving a plain agent without harness", async () => {
    const page = await repo.listConversations({ ...range, scope: sc(SERVICE), limit: 10 });
    expect(page.items.map((c) => c.harness)).toEqual([SERVICE]);
    const filtered = await repo.listConversations({ ...range, scope: sc(SERVICE), limit: 10, harness: SERVICE });
    expect(filtered.items).toHaveLength(1);
    const none = await repo.listConversations({ ...range, scope: sc(SERVICE), limit: 10, harness: "otro" });
    expect(none.items).toHaveLength(0);
    const plain = await repo.listConversations({ ...range, scope: sc(PLAIN), limit: 10 });
    expect(plain.items[0]!.harness).toBeNull();
  });

  it("counts denied commands and sandboxes of the conversation", async () => {
    const [c] = (await repo.listConversations({ ...range, scope: sc(SERVICE), limit: 10 })).items;
    expect(c).toMatchObject({ permissionsDenied: 1, sandboxCount: 1 });
  });

  it("reads the revision from the current and the deprecated OTel name", async () => {
    const mine = await repo.listRevisions({ ...range, scope: sc(SERVICE) });
    expect(mine.map((r) => r.revision)).toContain("c".repeat(40));
    const old = await repo.listRevisions({ ...range, scope: sc(PLAIN) });
    expect(old.map((r) => r.revision)).toContain("d".repeat(40));
  });

  it("lists the sandbox with what the harness reported and its activity in order", async () => {
    const list = { ...range, scope: sc(SERVICE), sort: "recent" as const, offset: 0, limit: 10, nowMs: Date.now() };
    const page = await repo.listSandboxes(list);
    const [found] = page.items;
    expect(page.counts).toEqual({ all: 1, running: 0, stopped: 1, no_signal: 0 });
    expect((await repo.listSandboxes({ ...list, search: "t-0007", state: "stopped", denied: true })).items).toHaveLength(1);
    expect((await repo.listSandboxes({ ...list, search: "nada" })).counts.all).toBe(0);
    expect((await repo.listSandboxes({ ...list, state: "running" })).items).toEqual([]);
    expect((await repo.listSandboxes({ ...list, offset: 10 })).items).toEqual([]);
    expect(found).toMatchObject({ id: SBX, harness: SERVICE, taskId: "T-0007", lastEvent: "stopped", commands: 2, denied: 1, image: "weldon-img", conversationId: CONV });
    const detail = await repo.getSandbox(sc(SERVICE), SBX, range, 100);
    expect(detail!.activity.map((a) => a.name)).toEqual(["sandbox created", "bash", "bash", "sandbox stopped"]);
    expect(detail!.activity[1]).toMatchObject({ tool: "bash", detail: '{"command":"npm test"}', denied: false, result: "all passed", exitCode: 0 });
    expect(detail!.activity[2]).toMatchObject({ result: null, exitCode: null });
    expect(detail!.activity[2]!.denied).toBe(true);
    expect(await repo.getSandbox(sc(PLAIN), SBX, range, 100)).toBeNull(); // otro experimento no lo ve
  });
});
