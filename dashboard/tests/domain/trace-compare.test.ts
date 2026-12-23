import { describe, expect, it } from "vitest";
import { formatChange, olderFirst, parseCompare, relativeChange, unmatchedSpans } from "@/domain/trace-compare";
import { node } from "../fakes";

describe("trace comparison", () => {
  it("pairs spans by kind and name in order, and reports the ones left over", () => {
    const tool = (spanId: string, name: string) => node({ spanId, name, kind: "tool" });
    const a = [node({ spanId: "a", name: "agent", children: [tool("a1", "search"), tool("a2", "old")] })];
    const b = [node({ spanId: "b", name: "agent", children: [tool("b1", "search"), tool("b2", "search")] })];
    expect(unmatchedSpans(a, b)).toEqual({ onlyA: ["a2"], onlyB: ["b2"] });
  });

  it("gives the relative change, or nothing when A is zero", () => {
    expect(formatChange(relativeChange(2100, 3800)!)).toBe("+81%");
    expect(formatChange(relativeChange(100, 50)!)).toBe("-50%");
    expect(relativeChange(0, 5)).toBeNull();
  });

  it("reads exactly two different ids from the URL", () => {
    expect(parseCompare("a,b")).toEqual(["a", "b"]);
    for (const bad of [undefined, "a", "a,a", "a,b,c", "a,"]) expect(parseCompare(bad)).toBeNull();
  });

  it("puts the older trace first", () => {
    const times: Record<string, string> = { new: "2026-09-02T00:00:00Z", old: "2026-09-01T00:00:00Z" };
    expect(olderFirst(["new", "old"], (id) => times[id])).toEqual(["old", "new"]);
  });
});
