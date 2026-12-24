import { openAIPost, type OpenAIConnectionOptions } from "./openAIConnection.js";
import type { EmbeddingClient } from "../../../ports/outbound/evaluation.js";

/**
 * `EmbeddingClient` for any OpenAI-compatible `/embeddings` endpoint (OpenAI, Ollama, vLLM...). Reads `OPENAI_API_KEY` and
 * `OPENAI_BASE_URL` when not passed. A key is only required for OpenAI itself.
 */
export class OpenAIEmbeddingClient implements EmbeddingClient {
  readonly model: string;
  private readonly post: ReturnType<typeof openAIPost>;
  constructor(options: OpenAIConnectionOptions & { model?: string } = {}) {
    this.model = options.model ?? "text-embedding-3-small";
    this.post = openAIPost("OpenAIEmbeddingClient", options);
  }
  async embed({ texts }: { texts: string[] }): Promise<number[][]> {
    const body = await this.post("/embeddings", { model: this.model, input: texts }) as { data?: Array<{ index: number; embedding: number[] }> };
    if (!Array.isArray(body.data)) throw new Error("The embeddings response has no data");
    return [...body.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }
}
