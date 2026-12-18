import { describe, expect, it } from "vitest";
import { ReadCache, ttlSecondsFor, type CacheEvent } from "@/application/read-cache";
import { TraceQueryService } from "@/application/trace-query-service";
import { InMemoryQueryCache } from "@/adapters/outbound/redis/in-memory-query-cache";
import type { QueryCache } from "@/application/ports/query-cache";
import { FakeTraceRepository, OTHER_SCOPE, SCOPE } from "../helpers";

const NOW = Date.parse("2026-09-26T12:00:00Z");
const HOUR = 3_600_000;

/** Repositorio que cuenta las consultas de overview y tarda un poco, como ClickHouse. */
class CountingRepository extends FakeTraceRepository {
  overviewCalls = 0;
  override async getOverview(query: Parameters<FakeTraceRepository["getOverview"]>[0]) {
    this.overviewCalls++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return super.getOverview(query);
  }
}

function setup(store: QueryCache = new InMemoryQueryCache(() => NOW), now = () => NOW) {
  const repo = new CountingRepository();
  const events: Array<[CacheEvent, string]> = [];
  const cache = new ReadCache(store, now, (event, name) => events.push([event, name]));
  return { repo, events, service: new TraceQueryService(repo, now, undefined, cache), store };
}

/** Una petición del dashboard: el rango sale de `Date.now()` del navegador, así que cada una difiere en milisegundos. */
const request = (offsetMs: number, scope = SCOPE, rangeMs = HOUR) => ({ scope, from: new Date(NOW + offsetMs - rangeMs), to: new Date(NOW + offsetMs) });

describe("ReadCache", () => {
  it("serves the second identical request from the cache, even if its range differs by a few milliseconds", async () => {
    const { repo, service } = setup();
    await service.getOverview(request(0));
    await service.getOverview(request(40));
    expect(repo.overviewCalls).toBe(1);
  });

  it("recomputes after the TTL window passes", async () => {
    let now = NOW;
    const store = new InMemoryQueryCache(() => now);
    const { repo, service } = setup(store, () => now);
    await service.getOverview(request(0));
    now += 6_000;
    await service.getOverview({ scope: SCOPE, from: new Date(now - HOUR), to: new Date(now) });
    expect(repo.overviewCalls).toBe(2);
  });

  it("runs one query when 20 identical requests arrive at once (single-flight)", async () => {
    const { repo, events, service } = setup();
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => service.getOverview(request(i))));
    expect(repo.overviewCalls).toBe(1);
    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(events.filter(([event]) => event === "joined")).toHaveLength(19);
  });

  it("never serves one experiment's result to another", async () => {
    const { repo, service } = setup();
    await service.getOverview(request(0, SCOPE));
    await service.getOverview(request(0, OTHER_SCOPE));
    expect(repo.overviewCalls).toBe(2);
  });

  it("does not share results between different filters", async () => {
    const { repo, service } = setup();
    await service.getOverview({ ...request(0), stored: true });
    await service.getOverview({ ...request(0), stored: false });
    expect(repo.overviewCalls).toBe(2);
  });

  it("leaves a custom range in the past untouched", async () => {
    const { repo, service } = setup();
    const from = new Date(NOW - 10 * HOUR - 1234);
    const to = new Date(NOW - 5 * HOUR - 4321);
    const overview = await service.getOverview({ scope: SCOPE, from, to });
    expect(overview).toMatchObject({ fromMs: from.getTime(), toMs: to.getTime() });
    expect(repo.lastOverviewQuery).toMatchObject({ fromMs: from.getTime(), toMs: to.getTime() });
  });

  it("drops cached results when the experiment version changes (new data arrived)", async () => {
    const { repo, service, store } = setup();
    await service.getOverview(request(0));
    await store.bump(SCOPE.experimentId);
    await service.getOverview(request(0));
    expect(repo.overviewCalls).toBe(2);
  });

  it("keeps working, without cache, when the store fails", async () => {
    const broken: QueryCache = {
      get: async () => undefined,
      set: async () => undefined,
      version: async () => 0,
      bump: async () => undefined,
    };
    const { repo, service } = setup(broken);
    await service.getOverview(request(0));
    await service.getOverview(request(0));
    expect(repo.overviewCalls).toBe(2);
  });

  it("does not cache a failed query", async () => {
    const { repo, service } = setup();
    repo.failWith = new Error("clickhouse down");
    await expect(service.getOverview(request(0))).rejects.toThrow("clickhouse down");
    repo.failWith = undefined;
    await expect(service.getOverview(request(0))).resolves.toBeDefined();
    expect(repo.overviewCalls).toBe(2);
  });

  it("caches the trace list too", async () => {
    const { repo, service } = setup();
    let calls = 0;
    const listTraces = repo.listTraces.bind(repo);
    repo.listTraces = async (query) => (calls++, listTraces(query));
    await service.listTraces(request(0));
    await service.listTraces(request(10));
    expect(calls).toBe(1);
  });

  it("works without a cache (workers)", async () => {
    const repo = new CountingRepository();
    const service = new TraceQueryService(repo, () => NOW);
    await service.getOverview(request(0));
    await service.getOverview(request(0));
    expect(repo.overviewCalls).toBe(2);
  });
});

describe("ttlSecondsFor", () => {
  it.each([
    [HOUR, 5],
    [24 * HOUR, 15],
    [7 * 24 * HOUR, 60],
    [30 * 24 * HOUR, 60],
  ])("range %i ms -> %i s", (rangeMs, seconds) => {
    expect(ttlSecondsFor(rangeMs)).toBe(seconds);
  });
});
