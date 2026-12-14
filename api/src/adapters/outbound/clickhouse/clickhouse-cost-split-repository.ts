import type { ClickHouseClient } from "@clickhouse/client";
import { DEDUPED_READS } from "./client";
import { RepositoryUnavailableError } from "@/application/errors";
import type { CostSplitRepository } from "@/application/ports/cost-split-repository";
import type { CostSplitGroup, CostSplitItem } from "@/domain/cost-split";
import type { TenantScope } from "@/domain/tenant";
import type { TimeRange } from "@/domain/time-range";
import { OP, TRACE_WINDOW_MS, attr, COST, costOrNull } from "./clickhouse-trace-repository";
import { QueryLimiter } from "./query-limiter";
import { TENANT_SQL, tenantParams } from "./tenant-sql";

type Row = Record<string, unknown>;
type Params = Record<string, string | number | string[]>;

/** Las trazas del playground (ADR-071) son pruebas con mensajes inventados: no cuentan. */
const NOT_PLAYGROUND = `${attr("memtrace.playground")} != 'true'`;
const MAX_GROUPS = 200;

/** Clave del grupo y filtro de presencia. Una traza que usó dos versiones cuenta en las dos (ADR-067). */
const GROUPS: Record<CostSplitGroup, { key: string; present: string }> = {
  prompt_version: { key: "concat(PromptName, ' v', toString(PromptVersion))", present: "PromptName != ''" },
  // el entorno viaja en el recurso, igual en todos los spans de una traza
  environment: { key: "ResourceAttributes['deployment.environment.name']", present: "ResourceAttributes['deployment.environment.name'] != ''" },
  user: { key: "UserId", present: "UserId != ''" },
};

export class ClickHouseCostSplitRepository implements CostSplitRepository {
  private readonly spans: string;
  private readonly limiter: QueryLimiter;

  constructor(
    private readonly client: ClickHouseClient,
    database = "memtrace",
    maxConcurrentQueries = 3,
  ) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) throw new Error(`Invalid database name: ${database}`);
    this.limiter = new QueryLimiter(maxConcurrentQueries);
    this.spans = `${database}.otel_traces`;
  }

  async costsFor({ fromMs, toMs, scope, groupBy }: TimeRange & { scope: TenantScope; groupBy: CostSplitGroup }): Promise<CostSplitItem[]> {
    const g = GROUPS[groupBy];
    const p: Params = { fromMs, toMs, toWithWindowMs: toMs + TRACE_WINDOW_MS, ...tenantParams(scope) };
    const inRange = "Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toMs:Int64})";
    // el resto de los spans de una traza pueden terminar después de que acabe el rango
    const inWindow = "Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({toWithWindowMs:Int64})";
    const usedPairs = `SELECT TraceId, ${g.key} AS grp FROM ${this.spans} WHERE ${g.present} AND ${TENANT_SQL} AND ${NOT_PLAYGROUND} AND ${inRange} GROUP BY TraceId, grp`;

    const rows = await this.rows(
      `SELECT grp, ${COST}
       FROM ${this.spans} INNER JOIN (${usedPairs}) AS used USING (TraceId) WHERE ${TENANT_SQL} AND ${inWindow} AND ${OP} = 'chat'
       GROUP BY grp ORDER BY costUsd DESC NULLS LAST, grp LIMIT ${MAX_GROUPS}`,
      p,
    );
    return rows.map((r) => ({ key: String(r.grp), costUsd: costOrNull(r.costUsd) }));
  }

  private async rows(query: string, params: Params): Promise<Row[]> {
    try {
      return await this.limiter.run(async () => {
        const result = await this.client.query({ query, query_params: params, format: "JSONEachRow", clickhouse_settings: DEDUPED_READS });
        return await result.json<Row>();
      });
    } catch (error) {
      console.error("[memtrace-api] ClickHouse query failed:", error);
      throw new RepositoryUnavailableError(error);
    }
  }
}
