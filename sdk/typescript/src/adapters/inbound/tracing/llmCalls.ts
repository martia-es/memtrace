import { getTracing, type LlmCallOptions } from "../../../ports/inbound/tracing.js";

/** Records the standardized GenAI attributes on the current step. Never throws. */
export function traceLlmCall(provider: string, model: string, options: LlmCallOptions = {}): void {
  getTracing().traceLlmCall(provider, model, options);
}

/** Annotates the current (retriever) step with the chunks it returned (ADR-044). */
export function recordRetrievedChunks(documents: unknown): void {
  getTracing().recordRetrievedChunks(documents);
}
