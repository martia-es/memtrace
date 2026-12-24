import type { ChatClient } from "@/application/ports/chat-client";
import type { LlmClient, LlmCompletionRequest } from "@/application/ports/llm-client";
import { LlmUpstreamError } from "@/domain/errors";

/** API `chat/completions` de OpenAI (la hablan OpenAI, Groq, Gemini…), sobre el POST protegido contra SSRF. */
export class OpenAiCompatibleLlmClient implements LlmClient {
  constructor(private readonly http: ChatClient) {}

  async complete({ baseUrl, apiKey, model, messages }: LlmCompletionRequest): Promise<string> {
    const result = await this.http.send(
      `${baseUrl.replace(/\/+$/, "")}/chat/completions`,
      { model, messages, response_format: { type: "json_object" } },
      { Authorization: `Bearer ${apiKey}` },
    );
    if (result.error) throw new LlmUpstreamError(`The AI model did not answer: ${result.error}`);
    if (result.httpStatus !== 200) {
      // el mensaje del proveedor (clave mala, modelo que no existe, cuota) es lo que permite arreglarlo
      const detail = (result.body as { error?: { message?: unknown } } | null)?.error?.message;
      throw new LlmUpstreamError(`The AI model answered ${result.httpStatus}${typeof detail === "string" ? `: ${detail.slice(0, 300)}` : ""}`);
    }
    const content = (result.body as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new LlmUpstreamError("The AI model returned no text");
    return content;
  }
}
