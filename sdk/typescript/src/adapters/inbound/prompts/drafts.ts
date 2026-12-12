import { draftFix } from "../../../application/prompts/drafts.js";
import type { FixCase } from "../../../application/prompts/fix.js";
import { settings } from "../../../application/settings.js";
import type { PromptDrafts } from "../../../ports/outbound/drafts.js";
import type { LLMClient } from "../../../ports/outbound/evaluation.js";
import type { HttpOptions } from "../../outbound/http/client.js";
import { HttpPromptClient } from "../../outbound/http/promptClient.js";
import { get, type GetOptions } from "./loading.js";

function openDrafts(options: HttpOptions): PromptDrafts {
  return new HttpPromptClient({ ...options, baseUrl: options.baseUrl ?? settings.apiUrl, apiKey: options.apiKey ?? settings.apiKey });
}

/** Saves `content` as a **draft** of prompt `name` (ADR-072): a person reviews, tests and publishes it in MemTrace. */
export async function saveDraft(name: string, content: string, options: {
  rationale?: string; cause?: string; traceIds?: string[]; message?: string; basedOn?: number; baseUrl?: string; apiKey?: string; fetch?: typeof fetch;
} = {}): Promise<{ promptId: string; version: number }> {
  const { baseUrl, apiKey, fetch: fetchImpl, ...extra } = options;
  return openDrafts({ baseUrl, apiKey, fetch: fetchImpl }).saveDraft(name, content, extra);
}

/**
 * Reads the current version of prompt `name`, asks **your** LLM (`llm`) how to fix `cases`, and saves the result as a draft.
 * Nothing is published: a person reviews, tests and publishes it. Throws `FixProposalError` if the proposal would break the
 * agent (it changes the `{{variables}}`, or changes nothing).
 */
export async function proposeFix(name: string, cases: FixCase[], llm: LLMClient, options: GetOptions & {
  instructions?: string; model?: string; baseUrl?: string; apiKey?: string; fetch?: typeof fetch;
} = {}): Promise<{ promptId: string; version: number }> {
  const { tag, version, instructions, model, ...http } = options;
  const handle = await get(name, { tag, version });
  return draftFix(openDrafts(http), handle, cases, llm, { instructions, model });
}
