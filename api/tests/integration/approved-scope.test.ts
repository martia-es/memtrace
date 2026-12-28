/**
 * Declarado contra desplegado (ADR-113) de punta a punta, con Postgres y ClickHouse reales. Opt-in:
 * `POSTGRES_INTEGRATION_URL=postgres://… CLICKHOUSE_INTEGRATION=1 npm run test:integration`.
 */
import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClickHouseScopeObservationSource } from "@/adapters/outbound/clickhouse/clickhouse-scope-observation-source";
import { configFromEnv } from "@/adapters/outbound/clickhouse/client";
import { PostgresAlertRepository } from "@/adapters/outbound/postgres/postgres-alert-repository";
import { PostgresApprovedScopeRepository } from "@/adapters/outbound/postgres/postgres-approved-scope-repository";
import { PostgresAssistantRegistryRepository } from "@/adapters/outbound/postgres/postgres-assistant-registry-repository";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { PostgresPromptRepository } from "@/adapters/outbound/postgres/postgres-prompt-repository";
import { ApprovedScopeService } from "@/application/approved-scope-service";
import type { EmailSender, ScopeFindingEmail } from "@/application/ports/email-sender";
import { ScopeFindingNotifier } from "@/application/scope-finding-notifier";

const url = process.env.POSTGRES_INTEGRATION_URL;

describe.skipIf(!url || !process.env.CLICKHOUSE_INTEGRATION)("approved scope (postgres + clickhouse)", () => {
  let pool: Pool;
  let clickhouse: ClickHouseClient;
  let service: ApprovedScopeService;
  let repo: PostgresApprovedScopeRepository;
  let orgId: string;
  let experimentId: string;
  let approver: { id: string; email: string };
  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const serviceName = `scope-${stamp}`;
  const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };

  const span = (i: number, attributes: Record<string, string>, environment = "pro") => ({
    Timestamp: new Date(Date.now() + 1000).toISOString().replace("T", " ").replace("Z", ""),
    TraceId: `${stamp}-${i}`,
    SpanId: `${i}`,
    SpanName: "s",
    ServiceName: serviceName,
    ResourceAttributes: { "memtrace.experiment_id": experimentId, "deployment.environment.name": environment },
    SpanAttributes: attributes,
  });
  const insert = (values: object[]) => clickhouse.insert({ table: `${config.database}.otel_traces`, format: "JSONEachRow", values, clickhouse_settings: { date_time_input_format: "best_effort" } });
  const chat = (version: string) => ({ "gen_ai.operation.name": "chat", "gen_ai.response.model": "model-x", "memtrace.prompt.name": "answer", "memtrace.prompt.version": version });
  const toolCall = (name: string) => ({ "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": name });

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    clickhouse = createClient({ url: config.url, username: config.username, password: config.password, database: config.database });
    const identity = new PostgresIdentityRepository(pool);
    const userId = (await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'Ana') RETURNING id`, [`ana-${stamp}@example.com`])).rows[0]!.id;
    approver = { id: userId, email: `ana-${stamp}@example.com` };
    orgId = (await identity.createOrganization(`scope-org-${stamp}`, userId)).id;
    experimentId = (await identity.createExperiment(orgId, "weather", serviceName)).id;
    repo = new PostgresApprovedScopeRepository(pool);
    service = new ApprovedScopeService(
      repo,
      new ClickHouseScopeObservationSource(clickhouse, config.database),
      identity,
      new PostgresAssistantRegistryRepository(pool),
      new PostgresPromptRepository(pool),
    );
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [approver.id]);
    await pool.end();
    await clickhouse.close();
  });

  const input = { environment: "pro", prompts: [{ name: "answer", version: 12 }], models: ["model-x"], connections: [{ kind: "tool" as const, name: "a", via: null }], evaluationRunId: null, note: "" };

  it("signs, finds the differences once and emails them once", async () => {
    const scope = await service.approve(experimentId, input, approver);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await insert([span(1, chat("13")), span(2, toolCall("a")), span(3, toolCall("d")), span(4, chat("99"), "dev")]);
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const first = await service.checkAndRecord(experimentId);
    expect(first.checks[0]!.status).toBe("differs");
    expect(first.newFindings).toBe(2);
    expect((await service.checkAndRecord(experimentId)).newFindings).toBe(0);

    const findings = await service.findings([experimentId]);
    expect(findings.map((f) => [f.subject, f.approved, f.observed]).sort()).toEqual([["answer", "v12", "v13"], ["tool:d", null, "d"]]);
    expect(findings[0]).toMatchObject({ approvedBy: approver, scopeHash: scope.hash, environment: "pro" });

    await new PostgresAssistantRegistryRepository(pool).setDriftRecipients(experimentId, ["owner@example.com"]);
    const sent: ScopeFindingEmail[] = [];
    const email = { sendScopeFindingEmail: async (m: ScopeFindingEmail) => (sent.push(m), m.to.length) } as unknown as EmailSender;
    const notifier = new ScopeFindingNotifier(repo, new PostgresAlertRepository(pool), email, "http://app");
    await notifier.run();
    await notifier.run();
    expect(sent.filter((m) => m.experimentName === "weather")).toHaveLength(1);
  });

  it("marks a modified approval as mutated, never as valid", async () => {
    await pool.query(`UPDATE approved_scopes SET content_text = replace(content_text, 'model-x', 'model-y') WHERE experiment_id = $1`, [experimentId]);
    expect((await service.auditAll()).mutated).toBeGreaterThanOrEqual(1);
    expect((await service.list(experimentId))[0]!.mutatedAt).not.toBeNull();
    expect(await service.check(experimentId, "pro")).toBeNull();
    expect((await service.findings([experimentId])).some((f) => f.kind === "mutation")).toBe(true);
  });
});
