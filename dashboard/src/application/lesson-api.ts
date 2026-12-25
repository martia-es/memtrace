import type { LessonContentDto, LessonDetailDto, LessonEffectDto, LessonDraftResponse, LessonStatusDto, LessonSummaryDto } from "@contract";

export interface NewLessonInput extends LessonContentDto {
  findingId?: string;
  originMetrics?: Record<string, unknown>;
  evidenceTraceIds?: string[];
}

/** Puerto de las lecciones de Mem (ADR-104). */
export interface LessonApi {
  list(experimentId: string, signal?: AbortSignal): Promise<LessonSummaryDto[]>;
  effects(experimentId: string, signal?: AbortSignal): Promise<LessonEffectDto[]>;
  get(experimentId: string, lessonId: string, signal?: AbortSignal): Promise<LessonDetailDto>;
  draft(experimentId: string, input: { findingId: string; from: string; to: string }): Promise<LessonDraftResponse>;
  propose(experimentId: string, input: NewLessonInput): Promise<LessonSummaryDto>;
  edit(experimentId: string, lessonId: string, content: LessonContentDto): Promise<LessonSummaryDto>;
  transition(experimentId: string, lessonId: string, to: LessonStatusDto): Promise<void>;
  activate(experimentId: string, lessonId: string, environment: string): Promise<void>;
  deactivate(experimentId: string, lessonId: string, environment: string): Promise<void>;
}
