import type { Finding, Lesson, SavedLesson } from "../../domain/lesson.js";
import type { MemSource } from "../../ports/outbound/mem.js";

/** Findings you already have, and lessons kept in memory: Mem without MemTrace's API. */
export class InMemoryMemSource implements MemSource {
  readonly saved: Array<{ lesson: Lesson; match: Record<string, string[]> }> = [];
  constructor(private readonly items: Finding[] = []) {}

  async findings(): Promise<Finding[]> {
    return [...this.items];
  }

  async saveLesson(lesson: Lesson, match: Record<string, string[]>): Promise<SavedLesson> {
    this.saved.push({ lesson, match });
    return { lessonId: `local-${this.saved.length}`, status: "proposed", version: 1 };
  }
}
