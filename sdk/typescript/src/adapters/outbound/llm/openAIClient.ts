import { openAIPost, type OpenAIConnectionOptions } from "./openAIConnection.js";
import type { LLMClient, LLMReply } from "../../../ports/outbound/evaluation.js";

/** `LLMClient` for any OpenAI-compatible `/chat/completions` endpoint (OpenAI, Ollama, vLLM...). `model` is required. */
export class OpenAIJudgeClient implements LLMClient {
  readonly model: string;
  private readonly post: ReturnType<typeof openAIPost>;
  constructor(options: OpenAIConnectionOptions & { model: string }) {
    this.model = options.model;
    this.post = openAIPost("OpenAIJudgeClient", options);
  }
  async complete(args: { system: string; prompt: string; model?: string }): Promise<LLMReply> {
    const body = await this.post("/chat/completions", {
      model: args.model ?? this.model,
      messages: [{ role: "system", content: args.system }, { role: "user", content: args.prompt }],
    }) as { model?: string; choices?: Array<{ message?: { content?: unknown } }> };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("The chat completion has no text content");
    return { text: content, model: body.model };
  }
}
