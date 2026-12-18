import { describe, expect, it } from "vitest";
import { clampSplit, DEFAULT_SPLIT, moveSplit, parseSplit } from "@/domain/pane-split";

describe("pane-split", () => {
  it("keeps both panes at 260 px or more", () => {
    expect(clampSplit(0.05, 1000)).toBeCloseTo(0.26);
    expect(clampSplit(0.95, 1000)).toBeCloseTo(0.74);
    expect(clampSplit(0.5, 1000)).toBe(0.5);
  });
  it("splits evenly when both minimums do not fit", () => {
    expect(clampSplit(0.2, 500)).toBe(0.5);
  });
  it("falls back to the default for missing or invalid stored values", () => {
    for (const raw of [null, "", "abc", "0", "1", "-0.2", "7"]) expect(parseSplit(raw)).toBe(DEFAULT_SPLIT);
    expect(parseSplit("0.55")).toBe(0.55);
  });
  it("moves by pixels and clamps", () => {
    expect(moveSplit(0.4, 100, 1000)).toBeCloseTo(0.5);
    expect(moveSplit(0.4, -900, 1000)).toBeCloseTo(0.26);
    expect(moveSplit(0.4, 50, 0)).toBe(0.4);
  });
});
