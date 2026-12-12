/**
 * Prompts of the MemTrace registry, versioned and tagged per environment (ADR-067, ADR-068).
 *
 *     import { prompts } from "@memtrace-ai/sdk";
 *     const weather = await prompts.get("weather-system");   // follows the tag named like MEMTRACE_ENVIRONMENT
 *     const system = weather.compile({ city });               // per request: in memory, no network
 *
 * Needs `MEMTRACE_API_URL` (with the experiment id) and `MEMTRACE_API_KEY`; the prompt must belong to that agent.
 */
export { PromptHandle } from "../../../application/prompts/handle.js";
export { FixProposalError, suggestFix, type FixCase, type FixProposal } from "../../../application/prompts/fix.js";
export { PromptRegistry } from "../../../application/prompts/registry.js";
export {
  MissingVariableError, PromptError, PromptNotFoundError, PromptUnavailableError, PROMPT_OVERRIDE_HEADER, type Draft,
} from "../../../domain/prompt.js";
export { FilePromptCache } from "../../outbound/files/promptCache.js";
export { HttpPromptClient } from "../../outbound/http/promptClient.js";
export { proposeFix, saveDraft } from "./drafts.js";
export { get, type GetOptions } from "./loading.js";
export { override, overrideTokenOf, promptOverrideMiddleware } from "./override.js";
export { promptRegistry } from "./registry.js";
