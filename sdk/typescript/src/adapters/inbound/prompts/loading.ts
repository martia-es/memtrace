import type { PromptHandle } from "../../../application/prompts/handle.js";
import { promptRegistry } from "./registry.js";

export interface GetOptions {
  tag?: string;
  version?: number;
  /** Text to use if MemTrace cannot be reached and there is no disk cache (`MEMTRACE_PROMPT_CACHE_DIR`). */
  default?: string;
}

/** The handle of prompt `name`, loaded now so a mistake fails at startup. A `version` is fixed; a `tag` is followed. */
export function get(name: string, options: GetOptions = {}): Promise<PromptHandle> {
  return promptRegistry().get(name, options);
}
