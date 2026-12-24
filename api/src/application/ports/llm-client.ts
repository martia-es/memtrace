import type { LlmMessage } from "@/domain/dataset-generation";

export interface LlmCompletionRequest {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: LlmMessage[];
}

/** Modelo de IA de la organización (ADR-111). Lanza `LlmUpstreamError` si no contesta algo utilizable. */
export interface LlmClient {
  complete(request: LlmCompletionRequest): Promise<string>;
}
