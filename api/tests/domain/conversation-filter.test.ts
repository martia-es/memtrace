import { describe, expect, it } from "vitest";
import { formatMetricFilters, parseMetricFilters } from "@/domain/conversation-filter";

describe("parseMetricFilters", () => {
  it("reads field:operator:value pairs and round-trips them", () => {
    const filters = parseMetricFilters("latency:gt:5000,cost:lte:0.01");
    expect(filters).toEqual([
      { field: "latency", op: "gt", value: 5000 },
      { field: "cost", op: "lte", value: 0.01 },
    ]);
    expect(formatMetricFilters(filters)).toBe("latency:gt:5000,cost:lte:0.01");
  });

  it.each(["bogus:gt:1", "latency:near:1", "latency:gt", "latency:gt:abc", "latency:gt:-1", "latency:gt:1:2", "latency:gt:"])("rejects %s", (raw) => {
    expect(() => parseMetricFilters(raw)).toThrow();
  });

  it("limits how many filters can be combined", () => {
    expect(() => parseMetricFilters(Array(9).fill("tokens:gt:1").join(","))).toThrow(/At most/);
  });
});
