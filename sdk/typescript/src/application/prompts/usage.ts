import { fromRegistry } from "../../domain/prompt.js";
import type { UsageSink, UsedPrompt } from "../../ports/outbound/prompts.js";
import type { PromptHandle } from "./handle.js";

const USAGE_RETRY_SECONDS = 60;

/** Tells MemTrace, from time to time, which prompt versions this agent is using. */
export class UsageReporter {
  private next = 0;

  constructor(
    private readonly sink: UsageSink,
    private readonly environment: string | undefined,
    private readonly everySeconds: number,
    private readonly clock: () => number,
  ) {}

  /** Report on the next pass, e.g. after a tag moved. */
  soon(): void { this.next = 0; }

  async reportIfDue(handles: PromptHandle[], now: number): Promise<void> {
    if (now < this.next) return;
    const items: UsedPrompt[] = handles.filter((h) => fromRegistry(h.current)).map((h) => ({ name: h.name, tag: h.tag ?? null, version: h.current.version }));
    if (items.length === 0) { this.next = this.clock() + this.everySeconds; return; }
    try {
      await this.sink.report(this.environment, items);
      this.next = this.clock() + this.everySeconds;
    } catch {
      this.next = this.clock() + Math.min(USAGE_RETRY_SECONDS, this.everySeconds);
    }
  }
}
