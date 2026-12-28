import type { ClickHouseClient } from "@clickhouse/client";
import { RepositoryUnavailableError } from "@/application/errors";
import type { ScopeObservationSource } from "@/application/ports/approved-scope-repository";
import type { Observation } from "@/domain/approved-scope";
import type { TenantScope } from "@/domain/tenant";
import { DEDUPED_READS } from "./client";
import { QueryLimiter } from "./query-limiter";
import { TENANT_SQL, tenantParams } from "./tenant-sql";

type Row = Record<string, unknown>;

const sighting = (r: Row) => ({ traceId: r.traceId ? String(r.traceId) : null, firstSeenAt: new Date(Number(r.firstMs)).toISOString() });
const FIRST = "argMin(TraceId, Timestamp) AS traceId, toUnixTimestamp64Milli(min(Timestamp)) AS firstMs";

/** Lo que nombran los spans de un agente en un entorno (`deployment.environment.name`), para compararlo con su ficha (ADR-113). */
export class ClickHouseScopeObservationSource implements ScopeObservationSource {
  private readonly limiter: QueryLimiter;

  constructor(private readonly readClient: ClickHouseClient, private readonly database: string, maxConcurrentQueries = 3) {
    this.limiter = new QueryLimiter(maxConcurrentQueries);
  }

  async observe(scope: TenantScope, environment: string, from: Date, to: Date): Promise<Observation> {
    const where = `Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toMs:Int64})
      AND ${TENANT_SQL} AND lower(ResourceAttributes['deployment.environment.name']) = {environment:String}`;
    const params = { ...tenantParams(scope), environment: environment.toLowerCase(), fromMs: from.getTime(), toMs: to.getTime() };
    const select = (columns: string, filter: string, group = "") =>
      this.rows(`SELECT ${columns} FROM ${this.database}.otel_traces WHERE ${where} AND ${filter} ${group}`, params);

    const [counts, prompts, models, tools, agents] = await Promise.all([
      select(
        `countIf(Operation = 'chat') AS chatSpans, countIf(Operation = 'chat' AND ResponseModel = '') AS chatWithoutModel,
         countIf(Operation = 'chat' AND PromptName = '') AS chatWithoutPrompt, countIf(Operation = 'execute_tool') AS toolSpans,
         countIf(Operation = 'execute_tool' AND ToolName = '') AS toolsWithoutName`,
        "1",
      ),
      select(`PromptName AS name, PromptVersion AS version, ${FIRST}`, "PromptName != '' AND PromptVersion > 0", "GROUP BY name, version LIMIT 500"),
      select(`ResponseModel AS name, ${FIRST}`, "Operation = 'chat' AND ResponseModel != ''", "GROUP BY name LIMIT 200"),
      select(`ToolName AS name, McpServer AS mcpServer, ${FIRST}`, "Operation = 'execute_tool' AND ToolName != ''", "GROUP BY name, mcpServer LIMIT 500"),
      select(`SpanAttributes['memtrace.peer_agent'] AS name, ${FIRST}`, "SpanAttributes['memtrace.peer_agent'] != ''", "GROUP BY name LIMIT 200"),
    ]);

    const c = counts[0] ?? {};
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      chatSpans: Number(c.chatSpans ?? 0),
      chatWithoutModel: Number(c.chatWithoutModel ?? 0),
      chatWithoutPrompt: Number(c.chatWithoutPrompt ?? 0),
      toolSpans: Number(c.toolSpans ?? 0),
      toolsWithoutName: Number(c.toolsWithoutName ?? 0),
      prompts: prompts.map((r) => ({ name: String(r.name), version: Number(r.version), ...sighting(r) })),
      models: models.map((r) => ({ name: String(r.name), ...sighting(r) })),
      tools: tools.map((r) => ({ name: String(r.name), mcpServer: r.mcpServer ? String(r.mcpServer) : null, ...sighting(r) })),
      agents: agents.map((r) => ({ name: String(r.name), ...sighting(r) })),
    };
  }

  private async rows(query: string, params: Record<string, unknown>): Promise<Row[]> {
    try {
      return await this.limiter.run(async () => (await this.readClient.query({ query, query_params: params, format: "JSONEachRow", clickhouse_settings: DEDUPED_READS })).json<Row>());
    } catch (error) {
      console.error("[memtrace-api] ClickHouse query (scope observation) failed:", error);
      throw new RepositoryUnavailableError(error);
    }
  }
}
