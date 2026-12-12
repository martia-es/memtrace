/**
 * Tracing processor for the OpenAI Agents SDK for JavaScript (ADR-095): turns its traces and spans into MemTrace steps, with the
 * same attributes as the Python integration.
 *
 *     import { enableOpenAIAgentsInstrumentation } from "@memtrace-ai/sdk/openai-agents";
 *     enableOpenAIAgentsInstrumentation();   // after initTracer
 *
 * Needs `@openai/agents` (a peer dependency).
 */
import { addTraceProcessor, setTraceProcessors } from "@openai/agents";
import { MemTraceTracingProcessor } from "./processor.js";

let installed: MemTraceTracingProcessor | undefined;

/**
 * Registers a MemTrace tracing processor with the OpenAI Agents SDK, for all agents. Safe to call more than once. The Agents SDK also
 * uploads its traces to the OpenAI dashboard by default: pass `keepOpenAIExport: false` to send them only to MemTrace.
 */
export function enableOpenAIAgentsInstrumentation(options: { keepOpenAIExport?: boolean } = {}): MemTraceTracingProcessor {
  if (installed) return installed;
  const processor = new MemTraceTracingProcessor();
  if (options.keepOpenAIExport === false) setTraceProcessors([processor]);
  else addTraceProcessor(processor);
  return (installed = processor);
}
