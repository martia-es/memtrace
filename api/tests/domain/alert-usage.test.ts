import { describe, expect, it } from "vitest";
import { describeAlertRule, evaluateRule, formatAlertValue, timesTheUsual, validateAlertRule } from "@/domain/alert";

const base = { name: "Spike", metric: "tokens", comparator: "above", threshold: 3, windowMinutes: 60, params: { compare: "usual", floor: 10_000 } };

describe("usage alert rules", () => {
  it("accepts a rule against the usual and forces «above»", () => {
    const rule = validateAlertRule({ ...base, comparator: "below" });
    expect(rule.comparator).toBe("above");
    expect(rule.params).toEqual({ compare: "usual", floor: 10_000 });
    expect(describeAlertRule(rule)).toBe("Tokens more than 3× the usual and above 10000 (last 60 min)");
    expect(formatAlertValue(rule.metric, 4.23, rule.params)).toBe("4.2× the usual");
  });

  it("keeps a fixed limit without params", () => {
    expect(validateAlertRule({ ...base, metric: "model_calls", threshold: 500, params: {} }).params).toEqual({});
  });

  it("requires a minimum and a sensible number of times", () => {
    expect(() => validateAlertRule({ ...base, params: { compare: "usual" } })).toThrow();
    expect(() => validateAlertRule({ ...base, threshold: 1 })).toThrow();
    expect(() => validateAlertRule({ ...base, params: { compare: "weekly" } })).toThrow();
  });

  it("fires only above both the multiple and the minimum", () => {
    const rule = { comparator: "above" as const, threshold: 3, minSamples: 0, reminderMinutes: null };
    const event = (current: number, usual: number) => evaluateRule(rule, { value: timesTheUsual(current, usual, 10_000, 3), samples: 0 }, null, new Date()).event;
    expect(event(40_000, 12_400)).toBe("fired");
    expect(event(30_000, 12_400)).toBeNull();
    expect(event(9_000, 100)).toBeNull();
    expect(event(11_000, 100)).toBe("fired");
  });
});
