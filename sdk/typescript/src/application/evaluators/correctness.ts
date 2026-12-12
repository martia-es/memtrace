import { LLMJudgeEvaluator, text, type JudgeInput } from "./judge.js";

/** Judges whether `output` is correct by comparing it with `expectedOutput` *semantically*: the wording need not match. */
export class Correctness extends LLMJudgeEvaluator {
  readonly name = "correctness";
  buildPrompt({ input, output, expectedOutput }: JudgeInput): string {
    return (
      `Question:\n${text(input)}\n\n` +
      `Expected answer:\n${text(expectedOutput)}\n\n` +
      `Given answer:\n${text(output)}\n\n` +
      "Is the given answer correct, i.e. does it convey the same meaning as the expected " +
      "answer even if worded differently? Judge correctness only, ignore style."
    );
  }
}
