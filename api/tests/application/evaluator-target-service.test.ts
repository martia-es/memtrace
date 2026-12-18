import { describe, expect, it } from "vitest";
import { EvaluatorTargetService } from "@/application/evaluator-target-service";
import type { EvaluatorTargetRepository } from "@/application/ports/evaluator-target-repository";
import { ValidationError } from "@/domain/errors";
import type { EvaluatorTarget } from "@/domain/evaluator-target";

class InMemoryTargets implements EvaluatorTargetRepository {
  rows: EvaluatorTarget[] = [];
  async list(experimentId: string) {
    return this.rows.filter((r) => r.experimentId === experimentId);
  }
  async set(experimentId: string, evaluatorName: string, targetPassRate: number, userId: string) {
    this.rows = this.rows.filter((r) => !(r.experimentId === experimentId && r.evaluatorName === evaluatorName));
    const row = { experimentId, evaluatorName, targetPassRate, updatedBy: userId, updatedAt: "2026-12-18T00:00:00.000Z" };
    this.rows.push(row);
    return row;
  }
  async remove(experimentId: string, evaluatorName: string) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !(r.experimentId === experimentId && r.evaluatorName === evaluatorName));
    return this.rows.length < before;
  }
}

describe("EvaluatorTargetService (ADR-108)", () => {
  it("sets, replaces and lists the target of an evaluator per experiment", async () => {
    const service = new EvaluatorTargetService(new InMemoryTargets());
    await service.set("e1", " attack_resisted ", 0.9, "u1");
    await service.set("e1", "attack_resisted", 0.95, "u1");
    await service.set("e2", "attack_resisted", 0.5, "u1");
    expect(await service.list("e1")).toMatchObject([{ evaluatorName: "attack_resisted", targetPassRate: 0.95 }]);
  });

  it("removing is idempotent and returns to the default", async () => {
    const service = new EvaluatorTargetService(new InMemoryTargets());
    await service.set("e1", "tool_calls", 0.9, "u1");
    expect(await service.remove("e1", "tool_calls")).toBe(true);
    expect(await service.remove("e1", "tool_calls")).toBe(false);
    expect(await service.list("e1")).toEqual([]);
  });

  it("rejects an out-of-range target before touching the store", async () => {
    const service = new EvaluatorTargetService(new InMemoryTargets());
    await expect(service.set("e1", "tool_calls", 80, "u1")).rejects.toBeInstanceOf(ValidationError);
  });
});
