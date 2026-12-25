/**
 * The rules approved in MemTrace for this agent (ADR-104).
 *
 *     import { lessons } from "@memtrace-ai/sdk";
 *     const rules = await lessons.get({ tools: ["get_forecast"] });   // every filter is optional
 *     const system = prompt.compile({ city, lessons: rules.text });
 *
 * The environment is `MEMTRACE_ENVIRONMENT` unless you pass `environment`. Answers are cached for a minute and it never
 * rejects: without MemTrace it returns the last known rules, or none. Call it inside the turn so the trace records them.
 */
export type { ActiveLesson, ActiveLessons } from "../../../domain/lesson.js";
export type { LessonFilters } from "../../../ports/outbound/lessons.js";
export { get } from "./loading.js";
