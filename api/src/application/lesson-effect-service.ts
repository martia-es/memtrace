import type { ActiveRule, LessonEffectRepository, LessonOutcomeReader, StoredEffect } from "@/application/ports/lesson-effect";
import {
  EFFECT_BASELINE_DAYS, EFFECT_MIN_SAMPLE, EFFECT_TARGET_RATIO, effectStatus, failureRate,
  type DailyFailureCount, type FailureCount, type LessonEffectStatus,
} from "@/domain/lesson-effect";
import type { TenantScope } from "@/domain/tenant";

const DAY_MS = 86_400_000;
/** El gráfico enseña como mucho estos días con la regla puesta. */
const MAX_AFTER_DAYS = 90;

export interface LessonEffect {
  lessonId: string;
  environment: string;
  version: number;
  activatedAt: string;
  status: LessonEffectStatus;
  before: FailureCount | null;
  after: FailureCount;
  /** tasa máxima (0–1) para darla por buena */
  targetRate: number | null;
  minSample: number;
  daily: DailyFailureCount[];
}

export type ScopeResolver = (experimentId: string) => Promise<TenantScope | null>;

const sum = (days: DailyFailureCount[]): FailureCount =>
  days.reduce((acc, d) => ({ total: acc.total + d.total, failed: acc.failed + d.failed }), { total: 0, failed: 0 });

const sameActivation = (s: StoredEffect, r: ActiveRule) =>
  s.lessonId === r.lessonId && s.environment === r.environment && s.version === r.version && Date.parse(s.activatedAt) === Date.parse(r.activatedAt);

export class LessonEffectService {
  constructor(
    private readonly repo: LessonEffectRepository,
    private readonly outcomes: LessonOutcomeReader,
    private readonly scopeOf: ScopeResolver,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(experimentId: string): Promise<LessonEffect[]> {
    const scope = await this.scopeOf(experimentId);
    if (!scope) return [];
    const [rules, stored] = await Promise.all([this.repo.activeRules(experimentId), this.repo.stored(experimentId)]);
    const out: LessonEffect[] = [];
    for (const rule of rules) out.push((await this.measure(scope, rule, stored.find((s) => sameActivation(s, rule)))).effect);
    return out;
  }

  /** Una pasada del worker: guarda la línea base y marca, una sola vez por activación, las que no funcionan. */
  async evaluate(): Promise<{ rules: number; notWorking: number; failed: number }> {
    const [rules, stored] = await Promise.all([this.repo.activeRules(), this.repo.stored()]);
    let notWorking = 0;
    let failed = 0;
    for (const rule of rules) {
      try {
        const scope = await this.scopeOf(rule.experimentId);
        if (!scope) continue;
        const previous = stored.find((s) => sameActivation(s, rule));
        const { effect, record } = await this.measure(scope, rule, previous);
        if (!record) continue;
        const flag = effect.status === "not_working" && !record.notWorkingAt;
        if (flag) notWorking += 1;
        await this.repo.save({ ...record, notWorkingAt: flag ? this.now().toISOString() : record.notWorkingAt });
      } catch (error) {
        failed += 1;
        console.error(`[lesson-effect] lesson ${rule.lessonId} (${rule.environment}) failed:`, error);
      }
    }
    return { rules: rules.length, notWorking, failed };
  }

  private async measure(scope: TenantScope, rule: ActiveRule, previous?: StoredEffect): Promise<{ effect: LessonEffect; record: StoredEffect | null }> {
    const base = { lessonId: rule.lessonId, environment: rule.environment, version: rule.version, activatedAt: rule.activatedAt, minSample: EFFECT_MIN_SAMPLE };
    const unmeasured = { effect: { ...base, status: "unmeasured" as const, before: null, after: { total: 0, failed: 0 }, targetRate: null, daily: [] }, record: null };
    const finding = previous || !rule.findingId ? null : await this.outcomes.finding(scope, rule.findingId);
    const cause = previous?.cause ?? finding?.cause;
    if (!cause) return unmeasured;

    const activated = Date.parse(rule.activatedAt);
    const now = this.now().getTime();
    const days = await this.outcomes.daily(scope, rule.environment, cause, activated - EFFECT_BASELINE_DAYS * DAY_MS, activated);
    const measured = sum(days);
    // con poca muestra previa vale lo que midió Mem al detectar el problema
    const before = previous?.before ?? (measured.total >= EFFECT_MIN_SAMPLE && measured.failed > 0 ? measured : finding!.baseline);
    const afterDays = await this.outcomes.daily(scope, rule.environment, cause, activated, Math.min(now, activated + MAX_AFTER_DAYS * DAY_MS) + 1);
    const after = sum(afterDays);
    return {
      effect: { ...base, status: effectStatus(before, after), before, after, targetRate: failureRate(before) * EFFECT_TARGET_RATIO, daily: [...days, ...afterDays] },
      record: { lessonId: rule.lessonId, environment: rule.environment, version: rule.version, activatedAt: rule.activatedAt, cause, before, notWorkingAt: previous?.notWorkingAt ?? null },
    };
  }
}
