import type { PromptVersion } from "../../domain/prompt.js";

export interface Fetched { version: PromptVersion; etag: string | null }
export interface UsedPrompt { name: string; tag: string | null; version: number }

/** `fetch` resolves to `null` when the version the caller already holds is still the right one (304). */
export interface PromptSource {
  fetch(name: string, tag: string | undefined, version: number | undefined, etag: string | null): Promise<Fetched | null>;
  fetchOverride(name: string, token: string): Promise<PromptVersion | null>;
}
export interface UsageSink {
  report(environment: string | undefined, items: UsedPrompt[]): Promise<void>;
}
export interface PromptCache {
  load(name: string, tag: string | undefined, version: number | undefined): PromptVersion | undefined;
  store(name: string, tag: string | undefined, version: number | undefined, value: PromptVersion): void;
}
