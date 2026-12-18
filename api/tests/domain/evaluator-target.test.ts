import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors";
import { validateEvaluatorName, validateTargetPassRate } from "@/domain/evaluator-target";

describe("evaluator target (ADR-108)", () => {
  it("accepts a fraction in (0, 1]", () => {
    expect(validateTargetPassRate(0.9)).toBe(0.9);
    expect(validateTargetPassRate(1)).toBe(1);
  });

  it("rejects zero, negatives, more than 1 and non-finite values", () => {
    for (const bad of [0, -0.1, 1.01, 80, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => validateTargetPassRate(bad)).toThrow(ValidationError);
    }
  });

  it("trims the evaluator name and rejects empty or oversized ones", () => {
    expect(validateEvaluatorName("  attack_resisted ")).toBe("attack_resisted");
    expect(() => validateEvaluatorName("   ")).toThrow(ValidationError);
    expect(() => validateEvaluatorName("x".repeat(201))).toThrow(ValidationError);
  });
});
