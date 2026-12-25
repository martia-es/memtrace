import { describe, expect, it } from "vitest";
import type { ActiveRule, LessonEffectRepository, LessonOutcomeReader, StoredEffect } from "@/application/ports/lesson-effect";
import { LessonEffectService } from "@/application/lesson-effect-service";
import type { DailyFailureCount } from "@/domain/lesson-effect";

const rule: ActiveRule = { experimentId: "e1", lessonId: "l1", version: 1, environment: "dev", activatedAt: "2026-12-01T00:00:00.000Z", findingId: "f1" };
const scope = { experimentId: "e1", serviceName: "agent" };
const day = (total: number, failed: number): DailyFailureCount[] => [{ day: "2026-12-02", total, failed }];

function setup(after: DailyFailureCount[], rules: ActiveRule[] = [rule]) {
  const saved: StoredEffect[] = [];
  const repo: LessonEffectRepository = {
    activeRules: async () => rules,
    stored: async () => saved,
    save: async (e) => void saved.splice(0, saved.length, e),
  };
  const outcomes: LessonOutcomeReader = {
    finding: async () => ({ cause: { step: "get_forecast", error: "timeout", silent: false }, baseline: { total: 100, failed: 12 } }),
    daily: async (_s, _e, _c, from) => (from < Date.parse(rule.activatedAt) ? day(100, 12) : after),
  };
  const service = new LessonEffectService(repo, outcomes, async () => scope, () => new Date("2026-12-20T00:00:00Z"));
  return { service, saved };
}

describe("LessonEffectService", () => {
  it.each([
    [day(100, 4), "working"],
    [day(100, 6), "working"],
    [day(100, 9), "not_working"],
    [day(29, 0), "measuring"],
  ])("judges the rule against half of the baseline", async (after, status) => {
    const { service } = setup(after);
    expect((await service.list("e1"))[0]!.status).toBe(status);
  });

  it("does not measure a rule written by hand", async () => {
    const { service, saved } = setup(day(100, 9), [{ ...rule, findingId: null }]);
    expect((await service.list("e1"))[0]!.status).toBe("unmeasured");
    await service.evaluate();
    expect(saved).toHaveLength(0);
  });

  it("warns only once per activation and starts over when the rule is turned on again", async () => {
    const rules = [{ ...rule }];
    const { service, saved } = setup(day(100, 9), rules);
    expect((await service.evaluate()).notWorking).toBe(1);
    expect((await service.evaluate()).notWorking).toBe(0);
    expect(saved[0]!.notWorkingAt).toBe("2026-12-20T00:00:00.000Z");
    rules[0] = { ...rule, activatedAt: "2026-12-10T00:00:00.000Z" };
    expect((await service.evaluate()).notWorking).toBe(1);
  });
});
