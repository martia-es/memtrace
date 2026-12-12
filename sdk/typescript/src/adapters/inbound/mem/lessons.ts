import { saveLesson } from "../../../application/mem/lessons.js";
import type { Lesson, SavedLesson } from "../../../domain/lesson.js";
import { openSource, type SourceOptions } from "./source.js";

export { distill } from "../../../application/mem/distill.js";

export async function save(lesson: Lesson, options: SourceOptions & { match?: Record<string, string[]> } = {}): Promise<SavedLesson> {
  return saveLesson(openSource(options), lesson, options.match);
}
