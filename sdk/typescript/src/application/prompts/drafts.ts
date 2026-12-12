import type { Draft } from "../../domain/prompt.js";
import type { PromptDrafts } from "../../ports/outbound/drafts.js";
import type { LLMClient } from "../../ports/outbound/evaluation.js";
import { suggestFix, type FixCase } from "./fix.js";
import type { PromptHandle } from "./handle.js";

/** Asks `llm` how to fix the prompt of `handle` for `cases` and saves the answer as a draft. */
export async function draftFix(
  drafts: PromptDrafts, handle: PromptHandle, cases: FixCase[], llm: LLMClient,
  options: { instructions?: string; model?: string } = {},
): Promise<Draft> {
  const proposal = await suggestFix(handle.content, cases, llm, options);
  return drafts.saveDraft(handle.name, proposal.content, {
    rationale: proposal.rationale,
    cause: cases.find((c) => c.error)?.error,
    traceIds: cases.map((c) => c.traceId).filter((id): id is string => !!id),
    message: "Proposed fix",
    basedOn: handle.version > 0 ? handle.version : undefined,
  });
}
