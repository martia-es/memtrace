import { describe, expect, it } from "vitest";
import { barHeight, slowThresholdMs, turnState } from "@/domain/turn-strip";

const d = (...ms: number[]) => ms.map((durationMs) => ({ durationMs }));

describe("slowThresholdMs", () => {
  it("is the P90 of the conversation and needs at least 5 turns", () => {
    expect(slowThresholdMs(d(1, 2, 3, 4))).toBeNull();
    expect(slowThresholdMs(d(...Array.from({ length: 10 }, (_, i) => (i + 1) * 100)))).toBe(900);
  });
});

describe("turnState", () => {
  it("error wins over slow; slow is strictly above the threshold", () => {
    expect(turnState({ status: "error", durationMs: 9000 }, 900)).toBe("error");
    expect(turnState({ status: "ok", durationMs: 901 }, 900)).toBe("slow");
    expect(turnState({ status: "ok", durationMs: 900 }, 900)).toBe("ok");
    expect(turnState({ status: "ok", durationMs: 9000 }, null)).toBe("ok");
  });
});

describe("barHeight", () => {
  it("scales to the longest turn with a floor so a bar is always visible", () => {
    expect(barHeight(500, 1000)).toBe(0.5);
    expect(barHeight(1, 1000)).toBe(0.12);
    expect(barHeight(0, 0)).toBe(0.12);
  });
});
