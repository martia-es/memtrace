import type { ClickHouseClient } from "@clickhouse/client";
import { DEDUPED_READS } from "./client";
import { dimSql, HOUR_MS, OVERVIEW_COLUMNS, type DimSource } from "./overview-sql";
import { TENANT_SQL } from "./tenant-sql";

/** Margen entre la marca de una inserción y el momento en que sus spans se ven seguro: hasta entonces la hora sigue pendiente. */
const SETTLE_MS = 30_000;

interface PendingHour {
  ServiceName: string;
  ExperimentId: string;
  hour: string | number;
}

/**
 * Recalcula las horas marcadas como cambiadas (ADR-106). Cada hora se calcula entera desde los spans sin duplicados y sustituye
 * a la anterior, así que repetir una pasada no cambia nada. La hora en curso no se guarda: la API la calcula en vivo.
 */
export class OverviewRollup {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly database = "memtrace",
    private readonly settleMs = SETTLE_MS,
  ) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) throw new Error(`Invalid database name: ${database}`);
  }

  async run(): Promise<{ hours: number }> {
    const pending = await this.pending();
    for (const hour of pending) await this.compute(hour);
    return { hours: pending.length };
  }

  /** Lo más reciente primero: es lo que mira el dashboard mientras se rellena el histórico. */
  private async pending(): Promise<PendingHour[]> {
    const result = await this.client.query({
      query: `SELECT d.ServiceName AS ServiceName, d.ExperimentId AS ExperimentId, toUnixTimestamp(d.Hour) AS hour
        FROM (SELECT ServiceName, ExperimentId, Hour, max(MarkedAt) AS marked FROM ${this.database}.overview_dirty_hours GROUP BY ServiceName, ExperimentId, Hour) AS d
        LEFT JOIN (SELECT ServiceName, ExperimentId, Hour, max(ComputedAt) AS computed FROM ${this.database}.overview_hours WHERE Dim = 'total' GROUP BY ServiceName, ExperimentId, Hour) AS c
          USING (ServiceName, ExperimentId, Hour)
        WHERE d.marked >= c.computed AND d.Hour + 3600 <= now()
        ORDER BY d.Hour DESC`,
      format: "JSONEachRow",
      clickhouse_settings: DEDUPED_READS,
    });
    return result.json<PendingHour>();
  }

  private async compute({ ServiceName, ExperimentId, hour }: PendingHour): Promise<void> {
    const clock = await this.client.query({ query: "SELECT toUnixTimestamp64Milli(now64(3)) AS now", format: "JSONEachRow", clickhouse_settings: DEDUPED_READS });
    const startedMs = Number((await clock.json<{ now: string }>())[0]!.now);
    const fromMs = Number(hour) * 1000;
    const params = { tenantService: ServiceName, tenantExperiment: ExperimentId, fromMs, toMs: fromMs + HOUR_MS, childToMs: fromMs + 2 * HOUR_MS, computedMs: startedMs - this.settleMs };
    const range = (to: string) => `${TENANT_SQL} AND Timestamp >= fromUnixTimestamp64Milli({fromMs:Int64}) AND Timestamp < fromUnixTimestamp64Milli({${to}:Int64})`;
    const source: DimSource = {
      spans: `${this.database}.otel_traces`,
      topics: `${this.database}.span_topics`,
      where: range("toMs"),
      childWhere: range("childToMs"),
      computedAt: "fromUnixTimestamp64Milli({computedMs:Int64})",
      hour: "toDateTime(intDiv({fromMs:Int64}, 1000))",
    };
    const insert = (rows: string) =>
      this.client.command({
        query: `INSERT INTO ${this.database}.overview_hours (ServiceName, ExperimentId, ${OVERVIEW_COLUMNS}) SELECT {tenantService:String}, {tenantExperiment:String}, * FROM (${rows})`,
        query_params: params,
        clickhouse_settings: { ...DEDUPED_READS, max_threads: 2 },
      });
    await insert((["model", "tool", "topic", "error"] as const).map((dim) => dimSql(dim, source)).join(" UNION ALL "));
    // la fila `total` va al final: es la que publica esta versión de la hora
    await insert(dimSql("total", source));
  }
}
