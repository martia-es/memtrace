/** Pure translation of what LangChain reports into MemTrace values. */
import type { LlmCall } from "@memtrace-ai/sdk";

export type Meta = Record<string, any> | undefined;
export type Serialized = { id?: string[]; name?: string } | undefined;

const asInt = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) ? v : undefined);
const get = (obj: any, key: string): any => (obj && typeof obj === "object" ? obj[key] : undefined);

/** (input, output, total) from `usage_metadata` (LangChain), `tokenUsage` / `token_usage` (OpenAI) or `usage` (Anthropic). */
function tokens(usage: any): [number | undefined, number | undefined, number | undefined] {
  if (!usage) return [undefined, undefined, undefined];
  const input = asInt(usage.input_tokens) ?? asInt(usage.promptTokens) ?? asInt(usage.prompt_tokens);
  const output = asInt(usage.output_tokens) ?? asInt(usage.completionTokens) ?? asInt(usage.completion_tokens);
  return [input, output, asInt(usage.total_tokens) ?? asInt(usage.totalTokens)];
}

/** Response data of an `LLMResult` (duck-typed): messages first, `llmOutput` as a fallback. */
export function responseToCall(response: any): LlmCall {
  let input: number | undefined, output: number | undefined, total: number | undefined;
  let model: string | undefined, responseId: string | undefined;
  const finish: string[] = [];
  for (const gens of response?.generations ?? []) {
    for (const gen of gens ?? []) {
      const msg = gen?.message;
      const meta = msg?.response_metadata ?? {};
      const info = gen?.generationInfo ?? gen?.generation_info ?? {};
      if (input === undefined && output === undefined) [input, output, total] = tokens(msg?.usage_metadata);
      model = model ?? meta.model_name ?? meta.model;
      responseId = responseId ?? msg?.id ?? meta.id;
      const reason = info.finish_reason ?? meta.finish_reason ?? meta.stop_reason;
      if (reason) finish.push(String(reason));
    }
  }
  const llmOutput = response?.llmOutput ?? response?.llm_output ?? {};
  if (input === undefined && output === undefined) [input, output, total] = tokens(llmOutput.tokenUsage ?? llmOutput.token_usage ?? llmOutput.usage);
  model = model ?? llmOutput.model_name ?? llmOutput.model;
  return { responseModel: model, responseId, finishReasons: finish, inputTokens: input, outputTokens: output, totalTokens: total };
}

export function requestToCall(metadata: Meta, params: Record<string, any> | undefined): LlmCall {
  const md = metadata ?? {}, p = params ?? {};
  return {
    provider: md.ls_provider ?? p._type,
    model: md.ls_model_name ?? p.model_name ?? p.model ?? p.model_id ?? p.modelName,
    temperature: md.ls_temperature ?? p.temperature,
    maxTokens: md.ls_max_tokens ?? p.max_tokens ?? p.maxTokens ?? p.max_tokens_to_sample,
    topP: p.top_p ?? p.topP,
    frequencyPenalty: p.frequency_penalty ?? p.frequencyPenalty,
    presencePenalty: p.presence_penalty ?? p.presencePenalty,
  };
}

/** `serialized` may be missing (LangGraph, runnables); LangChain passes `name` separately. */
export function stepName(serialized: Serialized, name: string | undefined, fallback: string): string {
  const id = serialized?.id;
  return name ?? serialized?.name ?? (id && id.length > 0 ? id[id.length - 1] : undefined) ?? fallback;
}

const toolCallsOf = (msg: any): unknown => {
  const calls = msg?.tool_calls ?? msg?.additional_kwargs?.tool_calls;
  return calls && calls.length > 0 ? calls : undefined;
};

export function messageDicts(messages: any[][]): Array<Record<string, unknown>> {
  return messages.flatMap((batch) => batch.map((m) => {
    const d: Record<string, unknown> = { role: m?._getType?.() ?? m?.type ?? m?.role ?? "user", content: m?.content ?? String(m) };
    const calls = toolCallsOf(m);
    if (calls) d.tool_calls = calls;
    return d;
  }));
}

export function generationDicts(response: any): Array<Record<string, unknown>> {
  return (response?.generations ?? []).flatMap((gens: any[]) => gens.map((g) => {
    const msg = g?.message;
    const d: Record<string, unknown> = { role: msg?._getType?.() ?? msg?.type ?? "assistant", content: g?.text ?? "" };
    const calls = toolCallsOf(msg);
    if (calls) d.tool_calls = calls;
    return d;
  }));
}
