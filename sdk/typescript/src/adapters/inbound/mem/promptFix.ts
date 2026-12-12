import { distill } from "../../../application/mem/distill.js";
import type { Finding } from "../../../domain/lesson.js";
import type { LLMClient } from "../../../ports/outbound/evaluation.js";
import type { HttpOptions } from "../../outbound/http/client.js";
import { proposeFix as proposePromptFix } from "../prompts/drafts.js";

export async function proposeFix(finding: Finding, name: string, llm: LLMClient, options: HttpOptions & {
  tag?: string; version?: number; model?: string;
} = {}): Promise<{ promptId: string; version: number }> {
  const lesson = await distill(finding, llm, { model: options.model });
  return proposePromptFix(name, [{ input: `Requests where: ${finding.rule}`, error: finding.decisiveError || finding.cause,
    traceId: finding.exampleTraceIds?.[0] }], llm, { ...options, instructions: `Apply this lesson: ${lesson.guidance} (applies when: ${lesson.situation})` });
}
