import type { Pool } from "pg";
import type { LessonOverrideRepository } from "@/application/ports/lesson-test";
import type { ActiveLesson, LessonMatch } from "@/domain/lesson";

export class PostgresLessonOverrideRepository implements LessonOverrideRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: { tokenHash: string; experimentId: string; lessonId: string; version: number; userId: string; ttlSeconds: number }): Promise<void> {
    await this.pool.query("DELETE FROM lesson_overrides WHERE expires_at < now() - interval '1 hour'");
    await this.pool.query(
      `INSERT INTO lesson_overrides (token_hash, experiment_id, lesson_id, version, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))`,
      [input.tokenHash, input.experimentId, input.lessonId, input.version, input.userId, input.ttlSeconds],
    );
  }

  async consume(tokenHash: string, experimentId: string): Promise<ActiveLesson | null> {
    const { rows } = await this.pool.query<{ lesson_id: string; version: number; title: string; guidance: string; match: LessonMatch }>(
      `UPDATE lesson_overrides o SET resolved_count = o.resolved_count + 1
         FROM lesson_versions v
        WHERE o.token_hash = $1 AND o.experiment_id = $2 AND o.expires_at > now() AND v.lesson_id = o.lesson_id AND v.version = o.version
        RETURNING o.lesson_id, o.version, v.title, v.guidance, v.match`,
      [tokenHash, experimentId],
    );
    const r = rows[0];
    return r ? { id: r.lesson_id, version: r.version, title: r.title, guidance: r.guidance, match: r.match, activatedAt: new Date().toISOString() } : null;
  }

  async uses(tokenHash: string): Promise<number> {
    const { rows } = await this.pool.query<{ resolved_count: number }>("SELECT resolved_count FROM lesson_overrides WHERE token_hash = $1", [tokenHash]);
    return rows[0]?.resolved_count ?? 0;
  }
}
