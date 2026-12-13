import type { ClickHouseClient } from "@clickhouse/client";
import { DEDUPED_READS } from "./client";
import type { TracePurger } from "@/application/ports/trace-purger";
import type { TenantScope } from "@/domain/tenant";
import { TENANT_SQL, tenantParams } from "./tenant-sql";

/**
 * Borra spans antiguos de un experimento (ADR-084, ADR-088): el nombre de servicio no basta, porque dos organizaciones pueden usar el mismo. Primero lo derivado (temáticas y episodios de Mem), que se localiza por las trazas que se van
 * a borrar, y después los spans. El índice `otel_traces_trace_id_ts` no lleva `ServiceName` ni contenido (solo ids y
 * tiempos) y lo vacía su propio TTL de techo.
 */
export class ClickHouseTracePurger implements TracePurger {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly database: string,
  ) {}

  async purge(scope: TenantScope, cutoff: Date): Promise<{ spans: number }> {
    const params = { ...tenantParams(scope), cutoffMs: cutoff.getTime() };
    const where = `${TENANT_SQL} AND Timestamp < fromUnixTimestamp64Milli({cutoffMs:Int64})`;
    // Hallazgos de Mem (Fase 2.1): se derivan de episodios que ya no existen pasado el plazo, y llevan ids de traza y el texto
    // normalizado de los errores. No cuelgan de un span concreto sino de la fecha de la pasada, así que se borran por fecha y
    // organización, y antes del atajo de abajo: pueden quedar viejos aunque ya no haya spans que borrar.
    for (const table of ["mem_findings", "mem_discovery_runs"]) {
      await this.client.command({
        query: `ALTER TABLE ${this.database}.${table} DELETE WHERE ${TENANT_SQL} AND RunAt < fromUnixTimestamp64Milli({cutoffMs:Int64})`,
        query_params: params,
        clickhouse_settings: { mutations_sync: "1" as const },
      });
    }
    const counted = await this.client.query({ query: `SELECT count() AS n FROM ${this.database}.otel_traces WHERE ${where}`, query_params: params, format: "JSONEachRow", clickhouse_settings: DEDUPED_READS });
    const spans = Number(((await counted.json()) as { n: string | number }[])[0]?.n ?? 0);
    if (spans === 0) return { spans: 0 };

    // `mutations_sync: 1` espera a que termine cada mutación: las temáticas se buscan en `otel_traces`, así que los spans
    // no pueden desaparecer antes.
    const settings = { mutations_sync: "1" as const };
    await this.client.command({
      query: `ALTER TABLE ${this.database}.span_topics DELETE WHERE TraceId IN (SELECT TraceId FROM ${this.database}.otel_traces WHERE ${where})`,
      query_params: params,
      clickhouse_settings: settings,
    });
    // Episodios de Mem (Fase 2.0): llevan texto de la conversación (objetivo y respuesta), así que siguen la misma retención.
    await this.client.command({
      query: `ALTER TABLE ${this.database}.mem_episodes DELETE WHERE TraceId IN (SELECT TraceId FROM ${this.database}.otel_traces WHERE ${where})`,
      query_params: params,
      clickhouse_settings: settings,
    });
    await this.client.command({ query: `ALTER TABLE ${this.database}.otel_traces DELETE WHERE ${where}`, query_params: params, clickhouse_settings: settings });
    // Fechas por conversación: se van las de las conversaciones que acabaron antes del plazo, es decir, sin ningún span vivo.
    await this.client.command({
      query: `ALTER TABLE ${this.database}.conversation_time_range DELETE WHERE ${TENANT_SQL} AND End < fromUnixTimestamp64Milli({cutoffMs:Int64})`,
      query_params: params,
      clickhouse_settings: settings,
    });
    // Totales por hora (ADR-106): se van las horas anteriores al plazo. La hora a medias conserva su marca y se recalcula.
    await this.client.command({
      query: `ALTER TABLE ${this.database}.overview_hours DELETE WHERE ${TENANT_SQL} AND Hour < fromUnixTimestamp64Milli({cutoffMs:Int64})`,
      query_params: params,
      clickhouse_settings: settings,
    });
    await this.client.command({
      query: `ALTER TABLE ${this.database}.overview_dirty_hours DELETE WHERE ${TENANT_SQL} AND Hour + 3600 <= fromUnixTimestamp64Milli({cutoffMs:Int64})`,
      query_params: params,
      clickhouse_settings: settings,
    });
    return { spans };
  }
}
