/** Turn recurring findings into reviewable lessons and prompt drafts using the application's model. */
export { InMemoryMemSource } from "../../../application/mem/sources.js";
export { LessonError, type Finding, type Lesson, type SavedLesson } from "../../../domain/lesson.js";
export { MemSourceError, type MemSource } from "../../../ports/outbound/mem.js";
export { findings } from "./findings.js";
export { distill, save } from "./lessons.js";
export { proposeFix } from "./promptFix.js";
