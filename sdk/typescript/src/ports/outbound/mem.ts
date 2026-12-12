import type { Finding, Lesson, SavedLesson } from "../../domain/lesson.js";

export class MemSourceError extends Error {}

/** Where Mem reads recurring findings and proposes lessons: MemTrace, or a local list. */
export interface MemSource {
  findings(window?: { since?: string; until?: string }): Promise<Finding[]>;
  saveLesson(lesson: Lesson, match: Record<string, string[]>): Promise<SavedLesson>;
}
