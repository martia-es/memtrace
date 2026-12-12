/**
 * Prompts of the registry, ready to use from an agent (ADR-068, ADR-095).
 *
 * `get()` returns a `PromptHandle`, not text: the version has to be decided *when the prompt is used*, so the handle keeps
 * the version it follows and the agent calls `handle.compile(...)` on every request. `compile()` never touches the network,
 * a timer follows the tag (`If-None-Match`: an unchanged tag costs an empty 304), the last known version keeps serving if
 * MemTrace is down, and the same timer tells MemTrace which versions this agent is using.
 */
import {
  PLAYGROUND_ATTRIBUTE, PROMPT_NAME_ATTRIBUTE, PROMPT_VERSION_ATTRIBUTE, PromptNotFoundError, PromptSourceError,
  PromptUnavailableError, defaultTag, fromRegistry, localDefault, type PromptVersion,
} from "../../domain/prompt.js";
import type { Fetched, PromptCache, PromptSource, UsageSink } from "../../ports/outbound/prompts.js";
import { PromptHandle, type HandleOwner, type Key } from "./handle.js";
import { PlaygroundOverrides } from "./overrides.js";
import { UsageReporter } from "./usage.js";

const MAX_BACKOFF_SECONDS = 300;
const TICK_SECONDS = 1;

const keyString = (key: Key) => JSON.stringify(key);

export interface RegistryOptions {
  usage?: UsageSink;
  cache?: PromptCache;
  annotate?: (attributes: Record<string, unknown>) => void;
  environment?: string;
  refreshSeconds?: number;
  usageSeconds?: number;
  allowOverride?: boolean;
  /** Seconds, monotonic. Injected by tests. */
  clock?: () => number;
  log?: (level: "debug" | "info" | "warn", message: string) => void;
}

export class PromptRegistry implements HandleOwner {
  private readonly environment: string | undefined;
  private readonly refreshSeconds: number;
  private readonly overrides?: PlaygroundOverrides;
  private readonly usage?: UsageReporter;
  private readonly clock: () => number;
  private readonly log: NonNullable<RegistryOptions["log"]>;
  private readonly handles = new Map<string, PromptHandle>();
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly source: PromptSource | undefined, private readonly options: RegistryOptions = {}) {
    this.environment = (options.environment ?? "").trim().toLowerCase() || undefined;
    this.refreshSeconds = Math.max(1, options.refreshSeconds ?? 30);
    this.clock = options.clock ?? (() => performance.now() / 1000);
    this.log = options.log ?? ((level, message) => { if (level === "warn") console.warn(`[MemTrace] ${message}`); });
    if (source) this.overrides = new PlaygroundOverrides(source, this.clock, (message) => this.log("warn", message));
    if (options.usage) this.usage = new UsageReporter(options.usage, this.environment, Math.max(1, options.usageSeconds ?? 300), this.clock);
  }

  /**
   * The handle of a prompt, asking MemTrace once (a few seconds at most) so a wrong name fails at startup. `tag` or `version`,
   * not both; with neither, it follows the tag named like `MEMTRACE_ENVIRONMENT`. `default` is the text to use if MemTrace
   * cannot be reached and there is no disk cache. Asking again for the same prompt returns the same handle.
   */
  async get(name: string, options: { tag?: string; version?: number; default?: string } = {}): Promise<PromptHandle> {
    let { tag, version } = options;
    if (tag !== undefined && version !== undefined) throw new Error("Pass tag or version, not both");
    if (version !== undefined && version < 1) throw new Error("version must be 1 or greater");
    if (tag === undefined && version === undefined) tag = defaultTag(this.environment);
    const key: Key = [name, tag, version];
    const existing = this.handles.get(keyString(key));
    if (existing) return existing;
    const handle = await this.open(key, options.default);
    const raced = this.handles.get(keyString(key)); // another caller opened it while we waited
    if (raced) return raced;
    this.handles.set(keyString(key), handle);
    this.ensureTimer();
    return handle;
  }

  async shutdown(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** One pass of the background work: follow the tags that are due and report usage. The timer calls it every second. */
  async runOnce(): Promise<void> {
    const now = this.clock();
    const handles = [...this.handles.values()];
    for (const handle of handles) {
      if (!this.isFinal(handle) && now >= handle.nextCheck) await this.refresh(handle);
    }
    await this.usage?.reportIfDue(handles, now);
  }

  // ----- opening -----

  private async open(key: Key, fallbackText: string | undefined): Promise<PromptHandle> {
    const [name, tag, version] = key;
    const now = this.clock();
    if (!this.source) {
      return new PromptHandle(this, key, this.fallback(key, fallbackText, "MEMTRACE_API_URL is not set"), null, now + this.refreshSeconds);
    }
    try {
      const fetched = await this.source.fetch(name, tag, version, null);
      if (!fetched) throw new PromptSourceError("empty answer"); // without an etag the registry always answers with the version
      this.options.cache?.store(name, tag, version, fetched.version);
      if (fetched.version.draft) this.log("warn", `Prompt '${name}' v${fetched.version.version} is a DRAFT (not reviewed yet). Use it to evaluate, not in production.`);
      return new PromptHandle(this, key, fetched.version, fetched.etag, now + this.refreshSeconds);
    } catch (error) {
      if (error instanceof PromptNotFoundError) throw error;
      if (!(error instanceof PromptSourceError)) throw error;
      // retry soon: the agent should leave the fallback as soon as MemTrace answers
      return new PromptHandle(this, key, this.fallback(key, fallbackText, error.message), null, now + Math.min(this.refreshSeconds, 5));
    }
  }

  private fallback(key: Key, text: string | undefined, reason: string): PromptVersion {
    const [name, tag, version] = key;
    const cached = this.options.cache?.load(name, tag, version);
    if (cached) {
      this.log("warn", `Prompt '${name}' served from the disk cache (v${cached.version}): ${reason}`);
      return cached;
    }
    if (text !== undefined) {
      this.log("warn", `Prompt '${name}' using the local default: ${reason}`);
      return localDefault(name, text);
    }
    throw new PromptUnavailableError(`Could not load prompt '${name}' from MemTrace and no default or cache is set: ${reason}`);
  }

  // ----- following the tag -----

  /** A pinned version never changes: once we hold the real one there is nothing to follow. */
  private isFinal(handle: PromptHandle): boolean {
    return handle.key[2] !== undefined && fromRegistry(handle.current);
  }

  private async refresh(handle: PromptHandle): Promise<void> {
    if (!this.source) return;
    const [name, tag, version] = handle.key;
    let fetched: Fetched | null;
    try {
      fetched = await this.source.fetch(name, tag, version, handle.etag);
    } catch (error) {
      if (!(error instanceof PromptNotFoundError || error instanceof PromptSourceError)) throw error;
      this.failed(handle, `${error.message} (keeping v${handle.current.version})`);
      return;
    }
    handle.failures = 0;
    handle.warned = false;
    handle.nextCheck = this.clock() + this.refreshSeconds;
    if (!fetched) return;
    const previous = handle.current.version;
    handle.current = fetched.version;
    handle.etag = fetched.etag;
    this.options.cache?.store(name, tag, version, fetched.version);
    if (previous !== fetched.version.version) {
      this.log("info", `Prompt '${name}' ${tag ? `tag '${tag}'` : ""} moved from v${previous} to v${fetched.version.version}`);
      this.usage?.soon();
    }
  }

  private failed(handle: PromptHandle, message: string): void {
    handle.failures += 1;
    handle.nextCheck = this.clock() + Math.min(this.refreshSeconds * 2 ** handle.failures, MAX_BACKOFF_SECONDS);
    if (!handle.warned) { // once per streak: a long outage must not flood the log
      this.log("warn", `Could not refresh prompt '${handle.name}': ${message}`);
      handle.warned = true;
    }
  }

  // ----- using it -----

  /** @internal */
  effective(handle: PromptHandle): [PromptVersion, boolean] {
    const granted = this.options.allowOverride ? this.overrides?.granted(handle.name) : null;
    return granted ? [granted, true] : [handle.current, false];
  }

  /**
   * Asks MemTrace which version `token` grants for the prompts in `names`, so the synchronous `compile()` of that request can
   * use it. `promptOverrideMiddleware` calls it before the request runs.
   */
  async prefetchOverride(token: string, names: string[] = [...new Set([...this.handles.values()].map((h) => h.name))]): Promise<void> {
    await this.overrides?.prefetch(token, names);
  }

  /** @internal */
  noteUse(version: PromptVersion, playground: boolean): void {
    if (!this.options.annotate || !fromRegistry(version)) return;
    try {
      const attributes: Record<string, unknown> = { [PROMPT_NAME_ATTRIBUTE]: version.name, [PROMPT_VERSION_ATTRIBUTE]: version.version };
      if (playground) attributes[PLAYGROUND_ATTRIBUTE] = true;
      this.options.annotate(attributes);
    } catch { /* instrumentation never breaks the agent */ }
  }

  // ----- timer -----

  private ensureTimer(): void {
    if (!this.source || this.timer) return;
    this.timer = setInterval(() => {
      if (this.running) return; // a slow pass must not pile up
      this.running = true;
      this.runOnce().catch(() => {}).finally(() => { this.running = false; });
    }, Math.min(TICK_SECONDS, this.refreshSeconds) * 1000);
    this.timer.unref(); // the timer alone never keeps the process alive
  }
}
