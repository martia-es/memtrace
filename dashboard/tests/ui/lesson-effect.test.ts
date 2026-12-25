import { mount } from "@vue/test-utils";
import { Quasar } from "quasar";
import { describe, expect, it } from "vitest";
import type { LessonEffectDto } from "@contract";
import { worstEffect } from "@/domain/lesson-effect";
import LessonEffectBars from "@/ui/components/LessonEffectBars.vue";

const effect = (over: Partial<LessonEffectDto>): LessonEffectDto => ({
  lessonId: "l1", environment: "dev", version: 1, activatedAt: "2026-12-12T00:00:00Z", status: "not_working",
  before: { total: 100, failed: 12 }, after: { total: 100, failed: 9 }, targetRate: 0.06, minSample: 30, daily: [], ...over,
});
const bars = (over: Partial<LessonEffectDto>) => mount(LessonEffectBars, { props: { effect: effect(over) }, global: { plugins: [Quasar] } }).text();

describe("lesson effect", () => {
  it("shows the environment that needs most attention", () => {
    const all = [effect({ status: "working" }), effect({ environment: "pre" })];
    expect(worstEffect(all, "l1")?.environment).toBe("pre");
    expect(worstEffect(all, "other")).toBeUndefined();
  });

  it("compares before and now, or says how many conversations are missing", () => {
    expect(bars({})).toMatch(/12.*9/);
    expect(bars({ status: "measuring", after: { total: 8, failed: 0 } })).toContain("8");
  });
});
