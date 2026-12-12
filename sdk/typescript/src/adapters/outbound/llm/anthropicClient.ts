import type { LLMClient, LLMReply } from "../../../ports/outbound/evaluation.js";

/** Optional Anthropic adapter for judges and lesson generation. Credentials stay in the application. */
export class AnthropicJudgeClient implements LLMClient {
  readonly model: string;
  private readonly apiKey: string;
  private readonly request: typeof fetch;
  constructor(options: { apiKey?: string; model?: string; fetch?: typeof fetch } = {}) {
    this.apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY ?? "";
    if (!this.apiKey) throw new Error("AnthropicJudgeClient requires an API key or ANTHROPIC_API_KEY");
    this.model = options.model ?? "claude-haiku-4-5-20251001";
    this.request = options.fetch ?? fetch;
  }
  async complete(args: { system: string; prompt: string; model?: string }): Promise<LLMReply> {
    const response = await this.request("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "content-type": "application/json", "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: args.model ?? this.model, max_tokens: 1024, system: args.system, messages: [{ role: "user", content: args.prompt }] }),
    });
    if (!response.ok) throw new Error(`Anthropic answered ${response.status}`);
    const body = await response.json() as { model?: string; content?: Array<{ type: string; text?: string }> };
    if (!Array.isArray(body.content)) throw new Error("Anthropic response has no content");
    return { text: body.content.filter((block) => block.type === "text").map((block) => block.text ?? "").join(""), model: body.model };
  }
}
