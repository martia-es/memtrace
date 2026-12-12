/**
 * Cruce del catálogo de precios con el ranking de calidad (ADR-025): una pasada, el segundo paso del CronJob `model-quality-sync`.
 * Raíz de composición propia: lee como `api_reader` y escribe como `api_writer`.
 */
import { configFromEnv, createEvaluationWriteClient, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import { ClickHouseModelMatchStore } from "@/adapters/outbound/clickhouse/clickhouse-model-match-store";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { refreshModelMatches } from "@/application/model-match-refresh";

async function main() {
  const config = configFromEnv();
  const reader = createReadOnlyClient(config);
  const writer = createEvaluationWriteClient(config);
  try {
    const started = Date.now();
    const keys = await refreshModelMatches(new ClickHouseTraceRepository(reader, config.database), new ClickHouseModelMatchStore(writer, config.database));
    console.log(`[model-match] keys=${keys} in ${Date.now() - started} ms`);
  } finally {
    await reader.close();
    await writer.close();
  }
}

main().catch((error) => {
  console.error("[model-match] failed:", error);
  process.exit(1);
});
