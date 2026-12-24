import type { EmbeddingClient } from "../../../ports/outbound/evaluation.js";

const OPENAI_URL = "https://api.openai.com/v1";

/**
 * `EmbeddingClient` for any OpenAI-compatible `/embeddings` endpoint (OpenAI, Ollama, vLLM...). Reads `OPENAI_API_KEY` and
 * `OPENAI_BASE_URL` when not passed. A key is only required for OpenAI itself.
 */
export class OpenAIEmbeddingClient implements EmbeddingClient {
  readonly model: string;
  private readonly url: string;
  private readonly apiKey: string;
  private readonly request: typeof fetch;
  constructor(options: { apiKey?: string; baseUrl?: string; model?: string; fetch?: typeof fetch } = {}) {
    const base = (options.baseUrl || process.env.OPENAI_BASE_URL || OPENAI_URL).replace(/\/+$/, "");
    this.apiKey = options.apiKey ?? process.env.OPENAI_API_KEY ?? "";
    if (!this.apiKey && base === OPENAI_URL) throw new Error("OpenAIEmbeddingClient requires an API key or OPENAI_API_KEY");
    this.url = `${base}/embeddings`;
    this.model = options.model ?? "text-embedding-3-small";
    this.request = options.fetch ?? fetch;
  }
  async embed({ texts }: { texts: string[] }): Promise<number[][]> {
    const response = await this.request(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
      body: JSON.stringify({ model: this.model, input: texts }),
    });
    if (!response.ok) throw new Error(`The embeddings server answered ${response.status}`);
    const body = await response.json() as { data?: Array<{ index: number; embedding: number[] }> };
    if (!Array.isArray(body.data)) throw new Error("The embeddings response has no data");
    return [...body.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }
}
