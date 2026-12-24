import { inject } from "vue";
import type { LessonApi } from "@/application/lesson-api";
import { LESSON_API } from "@/dependency-container";

export function useLessonApi(): LessonApi {
  const api = inject(LESSON_API);
  if (!api) throw new Error("LessonApi not provided: missing app.provide(LESSON_API, …) in main.ts");
  return api;
}
