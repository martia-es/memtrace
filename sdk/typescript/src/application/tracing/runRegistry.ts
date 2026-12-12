/** Runs: spans opened and closed by callbacks, identified by an id (LangChain.js, OpenAI Agents...). */
import { sc } from "../../domain/semconv.js";
import type { SpanHandle } from "../../ports/outbound/tracing.js";

interface Run { span: SpanHandle; startedAt: number }

export class RunRegistry {
  private readonly runs = new Map<string, Run>();

  get size(): number { return this.runs.size; }

  add(runId: string, span: SpanHandle): void {
    this.runs.set(runId, { span, startedAt: Date.now() });
  }

  get(runId: string): SpanHandle | undefined {
    return this.runs.get(runId)?.span;
  }

  take(runId: string): SpanHandle | undefined {
    const span = this.get(runId);
    this.runs.delete(runId);
    return span;
  }

  /** Ends the runs older than `ttlMs` (end callbacks that never arrived), marking them `memtrace.span.expired`. */
  expire(now: number, ttlMs: number): void {
    for (const [runId, run] of this.runs) {
      if (now - run.startedAt > ttlMs) {
        this.runs.delete(runId);
        try { run.span.setAttributes({ [sc.MEMTRACE_SPAN_EXPIRED]: true }); } finally { run.span.end(); }
      }
    }
  }

  clear(): void { this.runs.clear(); }
}
