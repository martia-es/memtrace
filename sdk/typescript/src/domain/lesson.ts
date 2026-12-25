export interface Finding {
  findingId: string; cause: string; rule: string; support: number; failures: number; failureRate: number; lift: number;
  decisiveStep?: string; decisiveError?: string; toolSequence?: string; occurrenceByPrompt?: Record<string, number>; exampleTraceIds?: string[];
}
export interface Lesson {
  findingId: string; title: string; guidance: string; situation: string; failure: string; rationale: string;
  match: Record<string, string[]>; evidenceTraceIds: string[]; originMetrics: Record<string, unknown>;
}
export class LessonError extends Error {}
export interface SavedLesson { lessonId: string; status: string; version: number }

/** A rule that is turned on for this agent, in the version that was activated. */
export interface ActiveLesson { id: string; version: number; title: string; guidance: string }

export interface ActiveLessons {
  items: ActiveLesson[];
  /** One `- rule` per line, ready for the `{{lessons}}` variable of a prompt. Empty when there are none. */
  text: string;
}

export function activeLessons(items: ActiveLesson[] = []): ActiveLessons {
  return { items, text: items.map((i) => `- ${i.guidance}`).join("\n") };
}
