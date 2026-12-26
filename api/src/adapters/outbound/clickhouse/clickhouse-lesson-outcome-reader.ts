import type { ClickHouseClient } from "@clickhouse/client";
import { RepositoryUnavailableError } from "@/application/errors";
import type { LessonOutcomeReader } from "@/application/ports/lesson-effect";
import type { FailedCase, FailedCaseReader } from "@/application/ports/lesson-test";
import type { DailyFailureCount, FailureCause, FailureCount } from "@/domain/lesson-effect";
import type { TenantScope } from "@/domain/tenant";
import { DEDUPED_READS } from "./client";
import { QueryLimiter } from "./query-limiter";
import { TENANT_SQL, tenantParams } from "./tenant-sql";

/** Causa que Mem usa para los fallos en los que ningún paso dio error (`analytics/mem/discovery.py`). */
const SILENT_CAUSE = "(sin error)";

/** `Cause` guarda «paso | error» tal como están en `mem_episodes`; `DecisiveError` del hallazgo no vale: escribe «(sin error)» si está vacío. */
export function parseCause(cause: string): FailureCause {
  if (cause === SILENT_CAUSE) return { step: "", error: "", silent: true };
  const [step = "", ...error] = cause.split(" | ");
  return { step, error: error.join(" | "), silent: false };
}

export class ClickHouseLessonOutcomeReader implements LessonOutcomeReader, FailedCaseReader {
  private readonly limiter: QueryLimiter;

  constructor(private readonly readClient: ClickHouseClient, private readonly database: string, maxConcurrentQueries = 3) {
    this.limiter = new QueryLimiter(maxConcurrentQueries);
  }

  async finding(scope: TenantScope, findingId: string): Promise<{ cause: FailureCause; baseline: FailureCount } | null> {
    const rows = await this.rows<{ Cause: string; Failures: number; Episodes: number }>(
      `SELECT f.Cause AS Cause, f.Failures AS Failures, r.Episodes AS Episodes
         FROM (SELECT * FROM ${this.database}.mem_findings FINAL WHERE ${TENANT_SQL} AND FindingId = {findingId:String} ORDER BY RunAt DESC LIMIT 1) AS f
         INNER JOIN (SELECT RunAt, Episodes FROM ${this.database}.mem_discovery_runs FINAL WHERE ${TENANT_SQL}) AS r ON r.RunAt = f.RunAt`,
      { ...tenantParams(scope), findingId },
    );
    const f = rows[0];
    if (!f) return null;
    return { cause: parseCause(f.Cause), baseline: { total: Number(f.Episodes), failed: Number(f.Failures) } };
  }

  async daily(scope: TenantScope, environment: string, cause: FailureCause, fromMs: number, toMs: number): Promise<DailyFailureCount[]> {
    const matches = cause.silent ? "HasError = 0" : "HasError = 1 AND DecisiveStep = {step:String} AND DecisiveError = {error:String}";
    const rows = await this.rows<{ day: string; total: string; failed: string }>(
      `SELECT toString(toDate(StartedAt, 'UTC')) AS day, count() AS total, countIf(Outcome = 'failed' AND ${matches}) AS failed
         FROM ${this.database}.mem_episodes FINAL
        WHERE ${TENANT_SQL}
          AND StartedAt >= fromUnixTimestamp64Milli({fromMs:Int64}) AND StartedAt < fromUnixTimestamp64Milli({toMs:Int64})
          AND TraceId IN (SELECT TraceId FROM ${this.database}.otel_traces
                           WHERE ${TENANT_SQL} AND ResourceAttributes['deployment.environment.name'] = {environment:String}
                             AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) - INTERVAL 1 DAY
                             AND Timestamp < fromUnixTimestamp64Milli({toMs:Int64}) + INTERVAL 1 DAY)
        GROUP BY day ORDER BY day`,
      { ...tenantParams(scope), environment, fromMs, toMs, step: cause.step, error: cause.error },
    );
    return rows.map((r) => ({ day: r.day, total: Number(r.total), failed: Number(r.failed) }));
  }

  async failedCases(scope: TenantScope, cause: FailureCause, limit: number): Promise<FailedCase[]> {
    const matches = cause.silent ? "HasError = 0" : "HasError = 1 AND DecisiveStep = {step:String} AND DecisiveError = {error:String}";
    return this.cases(`Outcome = 'failed' AND ${matches}`, { ...tenantParams(scope), step: cause.step, error: cause.error, limit });
  }

  async casesByTrace(scope: TenantScope, traceIds: string[]): Promise<FailedCase[]> {
    if (traceIds.length === 0) return [];
    return this.cases("TraceId IN {traceIds:Array(String)}", { ...tenantParams(scope), traceIds, limit: traceIds.length });
  }

  private async cases(where: string, params: Record<string, unknown>): Promise<FailedCase[]> {
    const rows = await this.rows<{ TraceId: string; Goal: string; Answer: string }>(
      `SELECT TraceId, Goal, Answer FROM ${this.database}.mem_episodes FINAL
        WHERE ${TENANT_SQL} AND Goal != '' AND ${where}
        ORDER BY StartedAt DESC LIMIT {limit:UInt32}`,
      params,
    );
    return rows.map((r) => ({ traceId: r.TraceId, question: r.Goal, answer: r.Answer }));
  }

  private async rows<T>(query: string, params: Record<string, unknown>): Promise<T[]> {
    try {
      return await this.limiter.run(async () => (await this.readClient.query({ query, query_params: params, format: "JSONEachRow", clickhouse_settings: DEDUPED_READS })).json<T>());
    } catch (error) {
      console.error("[memtrace-api] ClickHouse query (lesson effect) failed:", error);
      throw new RepositoryUnavailableError(error);
    }
  }
}
