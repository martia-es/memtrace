import { describe, expect, it } from "vitest";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { configFromEnv, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import { costOf, toPricingCatalog } from "@/domain/pricing";

const enabled = Boolean(process.env.CLICKHOUSE_INTEGRATION);

describe.skipIf(!enabled)("price stored with each span (ADR-025)", () => {
  it("matches model names the same way in ClickHouse as costOf does", async () => {
    const config = { ...configFromEnv(), password: process.env.CLICKHOUSE_PASSWORD ?? "memtrace-dev-only" };
    const client = createReadOnlyClient(config);
    const catalog = toPricingCatalog(await new ClickHouseTraceRepository(client, config.database).getModelPricing());
    // cada id del catálogo, tal cual y como podría llegar en una traza: con prefijo, con fecha, en mayúsculas
    const names = [...catalog.keys()].flatMap((id) => [id, `azure/${id}`, `${id}-2025-12-11`, `${id}-20250929`, id.toUpperCase()]);
    // en lotes: los parámetros viajan en la URL
    const rows: { name: string; price: number | null }[] = [];
    for (let i = 0; i < names.length; i += 200) {
      const result = await client.query({
        query: `SELECT name, ${config.database}_input_price(name) AS price FROM (SELECT arrayJoin({names:Array(String)}) AS name)`,
        query_params: { names: names.slice(i, i + 200) },
        format: "JSONEachRow",
      });
      rows.push(...(await result.json<{ name: string; price: number | null }>()));
    }
    const different = rows.filter((r) => {
      const expected = costOf(r.name, 1, 0, catalog);
      return expected === null ? r.price !== null : r.price === null || Math.abs(r.price - expected) > 1e-15;
    });
    expect(different.slice(0, 10).map((r) => [r.name, r.price, costOf(r.name, 1, 0, catalog)])).toEqual([]);
    expect(rows).toHaveLength(names.length);
    await client.close();
  }, 120_000);
});
