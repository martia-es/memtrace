import { activeLessons } from "../../../domain/lesson.js";
import type { ActiveLessons } from "../../../domain/lesson.js";
import type { ActiveLessonSource, LessonFilters } from "../../../ports/outbound/lessons.js";
import { HttpClient, httpError, type HttpOptions } from "./client.js";

/** `GET /lessons/active` of the experiment's API (ADR-104). Short timeout: it must never hold an agent back. */
export class HttpLessonClient implements ActiveLessonSource {
  private readonly http: HttpClient;

  constructor(options: HttpOptions = {}) {
    this.http = new HttpClient({ timeoutMs: 3000, ...options });
  }

  async fetchActive(environment: string, filters: Required<LessonFilters>, override?: string): Promise<ActiveLessons> {
    // `send` only takes single values per parameter; the filters repeat theirs
    const query = new URLSearchParams({ environment });
    for (const tool of filters.tools) query.append("tool", tool);
    for (const intent of filters.intents) query.append("intent", intent);
    for (const category of filters.errorCategories) query.append("errorCategory", category);
    if (override) query.set("override", override);
    const reply = await this.http.send("GET", "/lessons/active", { search: query });
    if (reply.status >= 400) throw await httpError(reply);
    const body = await reply.json();
    return activeLessons(body.items.map((i: any) => ({ id: String(i.id), version: Number(i.version), title: String(i.title), guidance: String(i.guidance) })));
  }
}
