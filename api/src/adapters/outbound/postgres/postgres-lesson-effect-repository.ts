import type { Pool } from "pg";
import type { ActiveRule, LessonEffectRepository, StoredEffect } from "@/application/ports/lesson-effect";
import type { FailureCause } from "@/domain/lesson-effect";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (v: Date | string) => new Date(v).toISOString();

export class PostgresLessonEffectRepository implements LessonEffectRepository {
  constructor(private readonly pool: Pool) {}

  async activeRules(experimentId?: string): Promise<ActiveRule[]> {
    if (experimentId !== undefined && !UUID.test(experimentId)) return [];
    const { rows } = await this.pool.query<{ experiment_id: string; lesson_id: string; version: number; environment: string; activated_at: Date; finding_id: string | null }>(
      `SELECT l.experiment_id, a.lesson_id, a.version, a.environment, a.activated_at, l.origin_metrics->>'findingId' AS finding_id
         FROM lesson_activations a JOIN lessons l ON l.id = a.lesson_id
        WHERE l.status = 'approved' AND ($1::uuid IS NULL OR l.experiment_id = $1)
        ORDER BY a.lesson_id, a.environment`,
      [experimentId ?? null],
    );
    return rows.map((r) => ({ experimentId: r.experiment_id, lessonId: r.lesson_id, version: r.version, environment: r.environment, activatedAt: iso(r.activated_at), findingId: r.finding_id }));
  }

  async stored(experimentId?: string): Promise<StoredEffect[]> {
    if (experimentId !== undefined && !UUID.test(experimentId)) return [];
    const { rows } = await this.pool.query<{ lesson_id: string; environment: string; version: number; activated_at: Date; cause: FailureCause; before_total: number; before_failed: number; not_working_at: Date | null }>(
      `SELECT e.lesson_id, e.environment, e.version, e.activated_at, e.cause, e.before_total, e.before_failed, e.not_working_at
         FROM lesson_effects e JOIN lessons l ON l.id = e.lesson_id
        WHERE $1::uuid IS NULL OR l.experiment_id = $1`,
      [experimentId ?? null],
    );
    return rows.map((r) => ({
      lessonId: r.lesson_id, environment: r.environment, version: r.version, activatedAt: iso(r.activated_at), cause: r.cause,
      before: { total: r.before_total, failed: r.before_failed }, notWorkingAt: r.not_working_at ? iso(r.not_working_at) : null,
    }));
  }

  async save(e: StoredEffect): Promise<void> {
    await this.pool.query(
      `INSERT INTO lesson_effects (lesson_id, environment, version, activated_at, cause, before_total, before_failed, not_working_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (lesson_id, environment) DO UPDATE SET version = $3, activated_at = $4, cause = $5, before_total = $6,
         before_failed = $7, not_working_at = $8, evaluated_at = now()`,
      [e.lessonId, e.environment, e.version, e.activatedAt, JSON.stringify(e.cause), e.before.total, e.before.failed, e.notWorkingAt],
    );
  }
}
