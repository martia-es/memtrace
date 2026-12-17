/**
 * Prepara una base de datos limpia para las pruebas de integración, una sola vez y antes de que arranque ningún fichero (si cada
 * fichero lo hiciera por su cuenta, el intercambio de tablas pisaría a los que escriben a la vez). Solo actúa con
 * `CLICKHOUSE_INTEGRATION`; en un clúster ya preparado no cambia nada.
 *
 * 1. `otel_traces` pasa a ReplacingMergeTree (ADR-099): en una base recién migrada aún es MergeTree, y el reenvío de spans de las
 *    pruebas se contaría dos veces. Lo hace el Job `dedupe-otel-traces`, que es idempotente.
 * 2. Si el catálogo de precios no tiene `gpt-4o` (en una base limpia está vacío hasta el primer `make pricing-sync`), se siembra uno
 *    de prueba y se vuelca a `model_price_lookup`, de donde el span toma su coste al insertarse. Al terminar se quita.
 */
import { createClient } from "@clickhouse/client";
import { configFromEnv } from "@/adapters/outbound/clickhouse/client";
import { OtelTracesDedupe } from "@/adapters/outbound/clickhouse/otel-traces-dedupe";

const SEED_SOURCE = "integration-test-seed";

export default async function setup() {
  if (!process.env.CLICKHOUSE_INTEGRATION) return;
  const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };
  const client = createClient({ url: config.url, username: config.username, password: config.password, database: config.database });
  const db = config.database;
  const dumpLookup = async () => {
    await client.command({ query: `TRUNCATE TABLE ${db}.model_price_lookup` });
    await client.command({ query: `INSERT INTO ${db}.model_price_lookup SELECT * FROM ${db}.model_price_lookup_source` });
  };
  try {
    await new OtelTracesDedupe(client, db, { catchupHours: 24 }).run();

    const known = await client.query({ query: `SELECT count() AS n FROM ${db}.model_pricing WHERE ModelId = 'gpt-4o'`, format: "JSONEachRow" });
    const seeded = Number((await known.json<{ n: string }>())[0]!.n) === 0;
    if (seeded) {
      await client.insert({
        table: `${db}.model_pricing`,
        format: "JSONEachRow",
        values: [{ ModelId: "gpt-4o", Provider: "openai", InputPricePerToken: 0.0000025, OutputPricePerToken: 0.00001, Source: SEED_SOURCE, UpdatedAt: "2026-01-01 00:00:00.000" }],
      });
      await dumpLookup();
    }
    return async () => {
      if (seeded) {
        await client.command({ query: `ALTER TABLE ${db}.model_pricing DELETE WHERE Source = '${SEED_SOURCE}'`, clickhouse_settings: { mutations_sync: "1" } });
        await dumpLookup();
      }
      await client.close();
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
