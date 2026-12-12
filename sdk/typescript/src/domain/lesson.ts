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
