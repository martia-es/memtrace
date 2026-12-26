import { LessonReader } from "../../../application/lessons/reader.js";
import { currentOverride } from "../../../application/prompts/overrides.js";
import { settings } from "../../../application/settings.js";
import { getTracing } from "../../../ports/inbound/tracing.js";
import type { ActiveLessons } from "../../../domain/lesson.js";
import type { LessonFilters } from "../../../ports/outbound/lessons.js";
import { HttpLessonClient } from "../../outbound/http/lessonClient.js";

let reader: LessonReader | undefined;

export function get(input: LessonFilters & { environment?: string } = {}): Promise<ActiveLessons> {
  reader ??= new LessonReader(settings.apiUrl ? new HttpLessonClient() : undefined, {
    environment: settings.environment,
    override: () => (settings.allowPromptOverride ? currentOverride() : undefined),
    annotate: (attributes) => getTracing().annotateCurrent(attributes),
  });
  return reader.get(input);
}
