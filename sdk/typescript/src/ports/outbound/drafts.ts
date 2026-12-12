import type { Draft } from "../../domain/prompt.js";

export interface DraftDetails {
  message?: string;
  basedOn?: number;
  traceIds?: string[];
  cause?: string;
  rationale?: string;
}

/** Saves proposals of a prompt as drafts (ADR-072): a tool can propose, only a person publishes. */
export interface PromptDrafts {
  saveDraft(name: string, content: string, details?: DraftDetails): Promise<Draft>;
}
