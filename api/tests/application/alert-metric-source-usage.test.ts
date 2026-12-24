import { describe, expect, it, vi } from "vitest";
import { TraceAlertMetricSource } from "@/application/alert-metric-source";

const now = new Date("2026-12-24T12:00:00Z");
const HOUR = 3_600_000;
const from = now.getTime() - HOUR;
const scope = { experimentId: "e1" } as never;
const totals = (over: Record<string, number | null> = {}) => ({ tokens: 0, modelCalls: 0, requests: 0, costUsd: 0, maxCallsPerRequest: 0, firstMs: null, ...over });

function setup(current: Record<string, number>, history: Record<string, number | null>) {
  const getUsage = vi.fn(async ({ toMs }: { toMs: number }) => totals(toMs === now.getTime() ? current : history));
  return new TraceAlertMetricSource({} as never, {} as never, async () => null, { usage: { getUsage } } as never);
}
const rule = (metric: string, params: object = {}, threshold = 3) => ({ metric, params, threshold, windowMinutes: 60 }) as never;
const usual = { compare: "usual", floor: 10 };

describe("usage metrics", () => {
  it("measures a fixed limit on the window", async () => {
    const source = setup({ tokens: 900, maxCallsPerRequest: 40 }, {});
    expect(await source.measure(rule("tokens"), scope, now)).toEqual({ value: 900, samples: 0 });
    expect(await source.measure(rule("max_calls_per_request"), scope, now)).toEqual({ value: 40, samples: 0 });
  });

  it("divides by the average window of the history", async () => {
    // 48 h de historia y 4800 tokens: 100 por hora
    const source = setup({ tokens: 500 }, { tokens: 4_800, firstMs: from - 48 * HOUR });
    expect((await source.measure(rule("tokens", usual), scope, now)).value).toBeCloseTo(5);
  });

  it("compares the busiest request with the average calls per request", async () => {
    const source = setup({ maxCallsPerRequest: 30 }, { modelCalls: 500, requests: 100, firstMs: from - 48 * HOUR });
    expect((await source.measure(rule("max_calls_per_request", usual), scope, now)).value).toBeCloseTo(6);
  });

  it("has no value with less than 24 h of history", async () => {
    expect((await setup({ tokens: 500 }, { tokens: 10, firstMs: from - 2 * HOUR }).measure(rule("tokens", usual), scope, now)).value).toBeNull();
    expect((await setup({ tokens: 500 }, {}).measure(rule("tokens", usual), scope, now)).value).toBeNull();
  });
});
