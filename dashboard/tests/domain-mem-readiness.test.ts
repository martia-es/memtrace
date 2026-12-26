import { describe, expect, it } from "vitest";
import { readinessRows } from "@/domain/mem-readiness";

const base = { conversations: 100, withSignal: 50, environments: ["dev"], lastAnalysisAt: "2026-12-26T04:20:00Z", problems: 2, aiModelConfigured: true };
const states = (over: Partial<typeof base> | { lastAnalysisAt: null }) => Object.fromEntries(readinessRows({ ...base, ...over }).map((r) => [r.id, r.state]));

describe("readinessRows", () => {
  it("is all good from half of the conversations with a signal", () => {
    expect(states({})).toEqual({ conversations: "ok", environment: "ok", signals: "ok", analysis: "ok", model: "ok" });
  });
  it("warns under the target and fails with no signal", () => {
    expect(states({ withSignal: 49 }).signals).toBe("warn");
    expect(states({ withSignal: 0 }).signals).toBe("bad");
  });
  it("fails what is missing", () => {
    expect(states({ conversations: 0, withSignal: 0, environments: [], lastAnalysisAt: null, aiModelConfigured: false } as never)).toEqual({
      conversations: "bad", environment: "bad", signals: "bad", analysis: "bad", model: "bad",
    });
  });
});
