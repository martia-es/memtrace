import { LessonError, type Lesson, type SavedLesson } from "../../domain/lesson.js";
import type { MemSource } from "../../ports/outbound/mem.js";

/** Proposes `lesson` for review; it needs a trigger (`match`) saying when it applies. */
export async function saveLesson(source: MemSource, lesson: Lesson, match: Record<string, string[]> = lesson.match): Promise<SavedLesson> {
  const trigger = Object.fromEntries(Object.entries(match).filter(([, values]) => values.length));
  if (!Object.keys(trigger).length) throw new LessonError("This lesson has no trigger: pass match with tools, errorCategories or intents");
  return source.saveLesson(lesson, trigger);
}
