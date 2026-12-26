import { activeLessons, type ActiveLessons } from "../../domain/lesson.js";
import { isOverrideToken } from "../../domain/prompt.js";
import { sc } from "../../domain/semconv.js";
import type { ActiveLessonSource, LessonFilters } from "../../ports/outbound/lessons.js";

const CACHE_SECONDS = 60;
const RETRY_SECONDS = 5;
const CACHE_SIZE = 256;

export interface LessonReaderOptions {
  environment?: string;
  annotate?: (attributes: Record<string, string>) => void;
  /** Seconds, monotonic. */
  clock?: () => number;
  /** The playground token of the request being served (ADR-071), if the agent opted in. */
  override?: () => string | undefined;
  warn?: (message: string) => void;
}

/** The active lessons an agent reads on each request: cached, and never a reason for the agent to fail. */
export class LessonReader {
  private readonly cache = new Map<string, { until: number; lessons: ActiveLessons }>();

  constructor(private readonly source: ActiveLessonSource | undefined, private readonly options: LessonReaderOptions = {}) {}

  async get(input: LessonFilters & { environment?: string } = {}): Promise<ActiveLessons> {
    const warn = this.options.warn ?? ((m: string) => console.warn(`[MemTrace] ${m}`));
    const environment = (input.environment ?? this.options.environment ?? "").trim().toLowerCase();
    if (!environment) {
      warn("No lessons: set MEMTRACE_ENVIRONMENT or pass environment");
      return activeLessons();
    }
    if (!this.source) return activeLessons();
    const filters = { tools: [...(input.tools ?? [])].sort(), intents: [...(input.intents ?? [])].sort(), errorCategories: [...(input.errorCategories ?? [])].sort() };
    const token = this.options.override?.();
    if (isOverrideToken(token)) return this.trying(environment, filters, token, warn);
    const key = JSON.stringify([environment, filters]);
    const now = (this.options.clock ?? (() => performance.now() / 1000))();
    let entry = this.cache.get(key);
    if (!entry || entry.until <= now) {
      try {
        entry = { until: now + CACHE_SECONDS, lessons: await this.source.fetchActive(environment, filters) };
      } catch (error) {
        warn(`Could not load the lessons, using the last known ones: ${error instanceof Error ? error.message : String(error)}`);
        entry = { until: now + RETRY_SECONDS, lessons: entry?.lessons ?? activeLessons() };
      }
      if (this.cache.size >= CACHE_SIZE) this.cache.clear();
      this.cache.set(key, entry);
    }
    const { lessons } = entry;
    if (lessons.items.length > 0) this.options.annotate?.({ [sc.MEMTRACE_LESSONS]: lessons.items.map((i) => `${i.id}@${i.version}`).join(",") });
    return lessons;
  }

  /** MemTrace is trying a rule: never cached, and the run is marked so it does not count. */
  private async trying(environment: string, filters: Required<LessonFilters>, token: string, warn: (m: string) => void): Promise<ActiveLessons> {
    try {
      const lessons = await this.source!.fetchActive(environment, filters, token);
      const ids = lessons.items.map((i) => `${i.id}@${i.version}`).join(",");
      this.options.annotate?.({ [sc.MEMTRACE_PLAYGROUND]: "true", ...(ids ? { [sc.MEMTRACE_LESSONS]: ids } : {}) });
      return lessons;
    } catch (error) {
      warn(`Could not load the lesson being tried: ${error instanceof Error ? error.message : String(error)}`);
      return activeLessons();
    }
  }
}
