import type { Finding, Lesson, SavedLesson } from "../../../domain/lesson.js";
import type { MemSource } from "../../../ports/outbound/mem.js";
import { HttpClient, type HttpOptions } from "./client.js";

export class HttpMemSource implements MemSource {
  private readonly http: HttpClient;

  constructor(options: HttpOptions = {}) {
    this.http = new HttpClient(options);
  }

  async findings(window: { since?: string; until?: string } = {}): Promise<Finding[]> {
    const reply = await this.http.request("GET", "/mem/patterns", { query: { from: window.since, to: window.until } });
    return (await reply.json()).findings ?? [];
  }

  async saveLesson(lesson: Lesson, match: Record<string, string[]>): Promise<SavedLesson> {
    const reply = await this.http.request("POST", "/lessons", { json: { title: lesson.title, guidance: lesson.guidance,
      situation: lesson.situation, failure: lesson.failure, match, message: lesson.rationale, findingId: lesson.findingId,
      evidenceTraceIds: lesson.evidenceTraceIds, originMetrics: lesson.originMetrics } });
    const body = await reply.json();
    return { lessonId: String(body.lesson.id), status: String(body.lesson.status), version: Number(body.current.version) };
  }
}
