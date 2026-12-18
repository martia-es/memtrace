import { describe, expect, it } from "vitest";
import { formatMetricFilters, fromApiValue, parseHiddenColumns, parseMetricFilters, toApiValue } from "@/domain/conversation-filter";

describe("conversation filters", () => {
  it("round-trips the URL form and drops what is invalid", () => {
    const filters = parseMetricFilters("latency:gt:5000,cost:lte:0.01");
    expect(filters).toEqual([{ field: "latency", op: "gt", value: 5000 }, { field: "cost", op: "lte", value: 0.01 }]);
    expect(formatMetricFilters(filters)).toBe("latency:gt:5000,cost:lte:0.01");
    expect(parseMetricFilters("bogus:gt:1,latency:near:1,tokens:gt:-3,tokens:gt:abc,tokens:gt:9")).toEqual([{ field: "tokens", op: "gt", value: 9 }]);
    expect(parseMetricFilters(undefined)).toEqual([]);
    expect(formatMetricFilters([])).toBeUndefined();
  });

  it("types latency in seconds and sends milliseconds", () => {
    expect(toApiValue("latency", "5")).toBe(5000);
    expect(toApiValue("latency", "0,5")).toBe(500);
    expect(toApiValue("cost", "0.0003")).toBe(0.0003);
    expect(toApiValue("tokens", "")).toBeUndefined();
    expect(toApiValue("tokens", "-1")).toBeUndefined();
    expect(fromApiValue("latency", 7250)).toBe(7.25);
  });

  it("reads hidden columns defensively", () => {
    expect([...parseHiddenColumns('["cost","nope"]')]).toEqual(["cost"]);
    expect(parseHiddenColumns("{bad").size).toBe(0);
    expect(parseHiddenColumns(null).size).toBe(0);
  });
});
