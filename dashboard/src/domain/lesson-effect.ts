import type { LessonEffectDto } from "@contract";

const URGENCY: Record<LessonEffectDto["status"], number> = { not_working: 0, measuring: 1, working: 2, unmeasured: 3 };

/** El entorno que más atención pide de una regla: es el que se enseña en la lista. */
export function worstEffect(effects: LessonEffectDto[], lessonId: string): LessonEffectDto | undefined {
  return effects.filter((e) => e.lessonId === lessonId).sort((a, b) => URGENCY[a.status] - URGENCY[b.status])[0];
}

export const failureRate = (c: { total: number; failed: number }): number => (c.total === 0 ? 0 : c.failed / c.total);
