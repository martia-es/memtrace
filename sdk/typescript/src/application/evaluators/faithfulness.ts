import { LLMJudgeEvaluator, text, type JudgeInput } from "./judge.js";

/** Judges whether `output` is grounded in a source context, with no unsupported claims. Needs `metadata: { context }` on the item. */
export class Faithfulness extends LLMJudgeEvaluator {
  readonly name = "faithfulness";
  buildPrompt({ input, output, metadata }: JudgeInput): string {
    const context = metadata?.context;
    if (!context) {
      throw new Error("Faithfulness needs metadata: { context } on the item: the source text the output is supposed to be grounded in.");
    }
    return (
      `Context:\n${text(context)}\n\n` +
      `Question:\n${text(input)}\n\n` +
      `Answer:\n${text(output)}\n\n` +
      "Is every claim in the answer supported by the context, with no invented facts? " +
      "A partially unsupported answer is not faithful."
    );
  }
}
