/**
 * LLM-as-judge evaluators (ADR-029): a rubric (`buildPrompt`) plus a shared way of calling any `LLMClient` and turning its
 * answer into a `Score`. A malformed answer throws; the runner records that as an error score for just that item.
 */
import { createHash } from "node:crypto";
import type { EvaluatorArgs, Score } from "../../domain/evaluation.js";
import type { LLMClient, LLMReply } from "../../ports/outbound/evaluation.js";

const RESPONSE_INSTRUCTIONS =
  'Respond with a single JSON object and nothing else, of the shape {"score": true or false, "reasoning": "<one sentence>"}.';

export interface JudgeInput {
  input: unknown;
  output: unknown;
  expectedOutput?: unknown;
  metadata?: Record<string, unknown>;
}

/** Stand-in for `metadata` when fingerprinting a template: any key resolves to `"{key}"`. */
const placeholders = (): Record<string, unknown> => new Proxy({}, { get: (_t, key) => (typeof key === "string" ? `{${key}}` : undefined) });

export const text = (value: unknown): string => (value === undefined || value === null ? "None" : typeof value === "string" ? value : JSON.stringify(value));

export abstract class LLMJudgeEvaluator {
  abstract readonly name: string;
  protected readonly client: LLMClient;
  protected readonly model?: string;

  constructor(options: { client: LLMClient; model?: string }) {
    this.client = options.client;
    this.model = options.model;
  }

  /** The rubric-specific user prompt asking the LLM to judge `output`. */
  abstract buildPrompt(args: JudgeInput): string;

  /** Model that judges: the explicit `model`, else the client's default. */
  judgeModel(): string | undefined {
    return this.model ?? this.client.model;
  }

  /** Short, stable fingerprint of the rubric (ADR-043): system prompt plus the template rendered with placeholders. Same value as the Python SDK's. */
  promptHash(): string {
    let skeleton: string;
    try {
      skeleton = this.buildPrompt({ input: "{input}", output: "{output}", expectedOutput: "{expected_output}", metadata: placeholders() });
    } catch {
      skeleton = `<${this.constructor.name}>`;
    }
    return createHash("sha256").update(`${this.systemPrompt()}\x00${skeleton}`).digest("hex").slice(0, 16);
  }

  /** Override to change the judge's persona; keep the JSON response contract. */
  systemPrompt(): string {
    return `You are a strict, impartial evaluator. ${RESPONSE_INSTRUCTIONS}`;
  }

  async evaluate({ input, output, expectedOutput, metadata }: EvaluatorArgs): Promise<Score> {
    const prompt = this.buildPrompt({ input, output, expectedOutput, metadata });
    const reply = await this.ask(prompt);
    const parsed = parseResponse(reply.text);
    return this.verdict(reply, Boolean(parsed.score), "boolean", parsed.reasoning);
  }

  protected async ask(prompt: string): Promise<LLMReply> {
    const raw = await this.client.complete({ system: this.systemPrompt(), prompt, model: this.model });
    return typeof raw === "string" ? { text: raw } : raw;
  }

  /** The `Score` of this judge for the model's answer. */
  protected verdict(reply: LLMReply, value: number | boolean, dataType: "numeric" | "boolean", reasoning: unknown): Score {
    return {
      name: this.name,
      value,
      dataType,
      source: "llm_judge",
      comment: typeof reasoning === "string" ? reasoning : undefined,
      judgeModel: reply.model ?? this.judgeModel(),
      judgePromptHash: this.promptHash(),
    };
  }
}

function parseResponse(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`LLM judge returned non-JSON output: ${JSON.stringify(raw)}`);
  }
  if (typeof parsed !== "object" || parsed === null || !("score" in parsed)) throw new Error(`LLM judge response missing 'score': ${JSON.stringify(raw)}`);
  return parsed as Record<string, unknown>;
}
