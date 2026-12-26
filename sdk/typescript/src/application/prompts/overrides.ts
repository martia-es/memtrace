/** Playground overrides (ADR-071): the token of the request being served and the versions MemTrace granted to it. */
import { AsyncLocalStorage } from "node:async_hooks";
import { isOverrideToken, type PromptVersion } from "../../domain/prompt.js";
import type { PromptSource } from "../../ports/outbound/prompts.js";

const OVERRIDE_CACHE_SECONDS = 300;
const OVERRIDE_CACHE_SIZE = 64;

const overrides = new AsyncLocalStorage<{ token?: string }>();

/** Runs `fn` as if MemTrace's playground had asked for it: `compile()` inside it uses the version `token` grants. */
export function withPromptOverride<T>(token: string | undefined | null, fn: () => T): T {
  return overrides.run({ token: token ?? undefined }, fn);
}

/** The token of the request being served, if any. */
export const currentOverride = (): string | undefined => overrides.getStore()?.token;

export class PlaygroundOverrides {
  private readonly cache = new Map<string, [expires: number, version: PromptVersion | null]>();

  constructor(
    private readonly source: PromptSource,
    private readonly clock: () => number,
    private readonly warn: (message: string) => void,
  ) {}

  // `compile()` is synchronous, so the playground's version is the one already fetched (see `prefetch`)
  granted(name: string): PromptVersion | null {
    const token = overrides.getStore()?.token;
    if (!token || !isOverrideToken(token)) return null;
    const cached = this.cache.get(`${name}\0${token}`);
    return cached && cached[0] > this.clock() ? cached[1] : null;
  }

  /** Asks MemTrace which version `token` grants for each prompt in `names` and keeps the answer for 5 minutes. */
  async prefetch(token: string, names: string[]): Promise<void> {
    if (!isOverrideToken(token)) return;
    const now = this.clock();
    for (const name of names) {
      const cacheKey = `${name}\0${token}`;
      const cached = this.cache.get(cacheKey);
      if (cached && cached[0] > now) continue;
      let granted: PromptVersion | null = null;
      try {
        granted = await this.source.fetchOverride(name, token);
        if (!granted) this.warn(`The playground override for prompt '${name}' was not accepted by MemTrace; using the normal version`);
      } catch (error) {
        this.warn(`Could not get the playground override of prompt '${name}' (${(error as Error).message}); using the normal version`);
        continue; // transient: do not cache the failure
      }
      if (this.cache.size >= OVERRIDE_CACHE_SIZE) {
        for (const [k, v] of this.cache) if (v[0] <= now) this.cache.delete(k);
        if (this.cache.size >= OVERRIDE_CACHE_SIZE) this.cache.clear();
      }
      this.cache.set(cacheKey, [now + OVERRIDE_CACHE_SECONDS, granted]);
    }
  }
}
