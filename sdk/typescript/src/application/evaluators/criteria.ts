/** Judges for a free-text criterion and for relevance, answering yes/no or on a 1-5 scale. */
import { jsonObject } from "../evaluation/llmJson.js";
import { LLMJudgeEvaluator, text, type JudgeInput } from "./judge.js";
import type { EvaluatorArgs, Score } from "../../domain/evaluation.js";
import type { LLMClient } from "../../ports/outbound/evaluation.js";

const BOOLEAN_PROMPT =
  'You are a strict, impartial evaluator. Respond with a single JSON object and nothing else, of the shape {"score": true or false, "reasoning": "<one sentence>"}.';
const SCALE_PROMPT =
  'You are a strict, impartial evaluator. Respond with a single JSON object and nothing else, of the shape {"score": <integer from 1 (not at all) to 5 (completely)>, "reasoning": "<one sentence>"}.';

export interface CriteriaOptions {
  /** Score name. */
  name: string;
  criteria: string;
  client: LLMClient;
  model?: string;
  /** The judge answers 1 to 5, stored as 0 to 1 (`(n - 1) / 4`). Boolean by default. */
  scale?: boolean;
}

class CriteriaJudge extends LLMJudgeEvaluator {
  readonly name: string;
  private readonly criteria: string;
  private readonly scale: boolean;

  constructor({ name, criteria, client, model, scale = false }: CriteriaOptions) {
    super({ client, model });
    if (!name.trim() || !criteria.trim()) throw new Error("name and criteria must not be empty");
    this.name = name;
    this.criteria = criteria;
    this.scale = scale;
  }

  override systemPrompt(): string {
    return this.scale ? SCALE_PROMPT : BOOLEAN_PROMPT;
  }

  buildPrompt({ input, output, expectedOutput }: JudgeInput): string {
    const expected = expectedOutput === undefined || expectedOutput === null ? "" : `Expected answer:\n${text(expectedOutput)}\n\n`;
    const question = this.scale ? "How well does the answer meet" : "Does the answer meet";
    return (
      `Criterion:\n${this.criteria}\n\n` +
      `Question:\n${text(input)}\n\n` +
      expected +
      `Answer:\n${text(output)}\n\n` +
      `${question} the criterion? Judge only the criterion.`
    );
  }

  override async evaluate({ input, output, expectedOutput, metadata }: EvaluatorArgs): Promise<Score> {
    const reply = await this.ask(this.buildPrompt({ input, output, expectedOutput, metadata }));
    const { score, reasoning } = jsonObject(reply.text);
    if (!this.scale) {
      if (typeof score !== "boolean") throw new Error(`LLM judge 'score' must be true or false: ${JSON.stringify(reply.text)}`);
      return this.verdict(reply, score, "boolean", reasoning);
    }
    if (typeof score !== "number" || ![1, 2, 3, 4, 5].includes(score))
      throw new Error(`LLM judge 'score' must be an integer from 1 to 5: ${JSON.stringify(reply.text)}`);
    const comment = typeof reasoning === "string" && reasoning ? `${score}/5: ${reasoning}` : `${score}/5`;
    return this.verdict(reply, (score - 1) / 4, "numeric", comment);
  }
}

/** Judges `output` against your own `criteria`, under the score name `name`. */
export class Criteria extends CriteriaJudge {}

/** `relevance`, 0 to 1: does `output` answer what was asked, without going off topic? */
export class Relevance extends CriteriaJudge {
  constructor({ client, model }: { client: LLMClient; model?: string }) {
    super({
      name: "relevance",
      criteria:
        "The answer addresses what the question asks, completely and without going off topic. " +
        "Do not judge whether it is factually correct.",
      client,
      model,
      scale: true,
    });
  }
}
