/** `context_precision`: how many of the retrieved chunks were useful for the question. */
import { jsonObject } from "../evaluation/llmJson.js";
import { LLMJudgeEvaluator, text, type JudgeInput } from "./judge.js";
import type { EvaluatorArgs, Score } from "../../domain/evaluation.js";

/**
 * 0 to 1: useful chunks / retrieved chunks, judged in one call per item. The chunks are the ones the retriever returned
 * while the task ran; with none, there is no score.
 */
export class ContextPrecision extends LLMJudgeEvaluator {
  readonly name = "context_precision";

  override systemPrompt(): string {
    return 'You are a strict, impartial evaluator. Respond with a single JSON object and nothing else, of the shape {"relevant": [<numbers of the useful fragments>], "reasoning": "<one sentence>"}.';
  }

  buildPrompt({ input, metadata }: JudgeInput): string {
    return (
      `Question:\n${text(input)}\n\n` +
      `Retrieved fragments:\n${String(metadata?.fragments)}\n\n` +
      "Which fragments contain information that helps to answer the question? List their numbers; an empty list if none does."
    );
  }

  // The base returns one `Score`; with no chunks there is none to give, hence the list.
  override async evaluate({ input, retrievedChunks }: EvaluatorArgs): Promise<any> {
    if (!retrievedChunks?.length) return [];
    const total = retrievedChunks.length;
    const fragments = retrievedChunks.map((c, i) => `[${i + 1}] ${c.text || c.source || c.id || ""}`).join("\n\n");
    const reply = await this.ask(this.buildPrompt({ input, output: undefined, metadata: { fragments } }));
    const { relevant, reasoning } = jsonObject(reply.text);
    if (!Array.isArray(relevant) || relevant.some((n) => !Number.isInteger(n) || n < 1 || n > total))
      throw new Error(`LLM judge 'relevant' must list fragment numbers from 1 to ${total}: ${JSON.stringify(reply.text)}`);
    const useful = new Set(relevant).size;
    const comment = typeof reasoning === "string" && reasoning ? `${useful}/${total}: ${reasoning}` : `${useful}/${total}`;
    const score: Score = this.verdict(reply, useful / total, "numeric", comment);
    return [score];
  }
}
