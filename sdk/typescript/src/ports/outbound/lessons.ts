import type { ActiveLessons } from "../../domain/lesson.js";

export interface LessonFilters { tools?: string[]; intents?: string[]; errorCategories?: string[] }

export interface ActiveLessonSource {
  /** Rejects if MemTrace cannot be asked. */
  fetchActive(environment: string, filters: Required<LessonFilters>, override?: string): Promise<ActiveLessons>;
}
