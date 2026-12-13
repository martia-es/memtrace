/**
 * Totales por hora de Overview y Errores (ADR-106): una pasada por ejecución, pensada para un CronJob cada minuto. Recalcula las
 * horas que han recibido datos. Necesita leer los spans e insertar en `overview_hours`: el usuario `default` del clúster local.
 */
import { createClient } from "@clickhouse/client";
import { configFromEnv } from "@/adapters/outbound/clickhouse/client";
import { OverviewRollup } from "@/adapters/outbound/clickhouse/overview-rollup";

async function main() {
  const config = configFromEnv();
  const client = createClient({
    url: config.url,
    username: config.username,
    password: config.password,
    database: config.database,
    request_timeout: 600_000,
  });
  try {
    const started = Date.now();
    const { hours } = await new OverviewRollup(client, config.database).run();
    console.log(`[rollup] ${hours} hour(s) recomputed in ${Date.now() - started} ms`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("[rollup] failed:", error);
  process.exit(1);
});
