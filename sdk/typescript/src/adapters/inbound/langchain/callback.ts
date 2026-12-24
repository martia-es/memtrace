/**
 * LangChain.js / LangGraph.js callback handler (ADR-024, ADR-095): turns the runs LangChain reports into MemTrace steps.
 *
 *     import { MemTraceCallbackHandler } from "@memtrace-ai/sdk/langchain";
 *     await chain.invoke(input, { callbacks: [new MemTraceCallbackHandler()] });
 *
 * Inside a `withStep`, its spans hang from it. Needs `@langchain/core` (a peer dependency). Same attributes as the Python handler.
 */
import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import {
  capture, capturesContent, endRun, llmAttributes, noteRetrieved, retrievedChunks, sc, startRun, type Attributes,
} from "@memtrace-ai/sdk";
import { instrumentMcpAdapters, patchMcpClient, SERVER_KEY } from "./mcp.js";
import { generationDicts, messageDicts, requestToCall, responseToCall, stepName, type Meta, type Serialized } from "./mapping.js";

// No top-level await: it breaks the CJS build. Both copies of the adapters are patched, because `import()` and `require()`
// load different classes: `require` covers CJS apps (it throws in ESM), `import()` covers ESM apps.
try {
  const name: string = "@langchain/mcp-adapters";
  patchMcpClient(require(name).MultiServerMCPClient?.prototype);
} catch { /* ESM, or not installed */ }
void instrumentMcpAdapters(); // patched before any MCP server finishes connecting

export class MemTraceCallbackHandler extends BaseCallbackHandler {
  name = "memtrace_callback_handler";
  /** run id -> agent it belongs to, to notice when another agent is called inside it */
  private agents = new Map<string, string>();

  private contextAttributes(tags: string[] | undefined, metadata: Meta): Attributes {
    const md = metadata ?? {};
    return {
      [sc.MEMTRACE_TAGS]: tags && tags.length > 0 ? tags.map(String) : undefined,
      [sc.MEMTRACE_METADATA]: Object.keys(md).length > 0 ? capture(md) ?? undefined : undefined,
      // `thread_id` is the LangGraph conversation identifier
      [sc.GEN_AI_CONVERSATION_ID]: md.session_id ?? md.conversation_id ?? md.thread_id,
      [sc.ENDUSER_ID]: md.user_id,
      // the graph's own root run has no `langgraph_*` keys, only `ls_integration`
      [sc.MEMTRACE_FRAMEWORK]: md.ls_integration === "langgraph" || Object.keys(md).some((k) => k.startsWith("langgraph_")) ? "langgraph" : "langchain",
    };
  }

  private start(name: string, type: "chain" | "tool" | "retriever" | "llm", runId: string, parentRunId: string | undefined, tags: string[] | undefined, metadata: Meta, extra: Attributes = {}): void {
    const peer = this.peerAgent(runId, parentRunId, metadata);
    startRun(name, type, { runId, parentRunId, attributes: { ...this.contextAttributes(tags, metadata), [sc.MEMTRACE_PEER_AGENT]: peer, ...extra } });
  }

  /** Name of the agent this run enters, only when it runs inside a different one (sub-agent). */
  private peerAgent(runId: string, parentRunId: string | undefined, metadata: Meta): string | undefined {
    const caller = parentRunId ? this.agents.get(parentRunId) : undefined;
    const agent: string | undefined = metadata?.lc_agent_name || caller; // `createAgent({ name })` sets it
    if (agent) this.agents.set(runId, agent);
    return caller && agent !== caller ? agent : undefined;
  }

  private end(runId: string, options: Parameters<typeof endRun>[1]): void {
    this.agents.delete(runId);
    endRun(runId, options);
  }

  // ----- chains / agents -----

  handleChainStart(chain: any, inputs: any, runId: string, parentRunId?: string, tags?: string[], metadata?: Meta, _runType?: string, name?: string): void {
    this.start(stepName(chain, name, "Chain"), "chain", runId, parentRunId, tags, metadata, { [sc.MEMTRACE_INPUT]: capture(inputs) });
  }
  handleChainEnd(outputs: any, runId: string): void { this.end(runId, { attributes: { [sc.MEMTRACE_OUTPUT]: capture(outputs) } }); }
  handleChainError(error: unknown, runId: string): void { this.end(runId, { error }); }

  // ----- tools -----

  handleToolStart(tool: any, input: string, runId: string, parentRunId?: string, tags?: string[], metadata?: Meta, name?: string): void {
    const toolName = stepName(tool, name, "Tool");
    this.start(toolName, "tool", runId, parentRunId, tags, metadata, { [sc.GEN_AI_TOOL_NAME]: toolName, [sc.MEMTRACE_MCP_SERVER]: metadata?.[SERVER_KEY], [sc.GEN_AI_TOOL_CALL_ARGUMENTS]: capture(input) });
  }
  handleToolEnd(output: any, runId: string): void {
    this.end(runId, { attributes: { [sc.GEN_AI_TOOL_CALL_RESULT]: capture(output?.content ?? output) } }); // a ToolMessage or a plain value
  }
  handleToolError(error: unknown, runId: string): void { this.end(runId, { error }); }

  // ----- retrievers -----

  handleRetrieverStart(retriever: any, query: string, runId: string, parentRunId?: string, tags?: string[], metadata?: Meta, name?: string): void {
    this.start(stepName(retriever, name, "Retriever"), "retriever", runId, parentRunId, tags, metadata, { [sc.MEMTRACE_INPUT]: capture(query) });
  }
  handleRetrieverEnd(documents: any[], runId: string): void {
    const chunks = retrievedChunks(documents);
    noteRetrieved(chunks);
    this.end(runId, { attributes: { [sc.MEMTRACE_RETRIEVER_DOCUMENTS]: chunks.length, [sc.MEMTRACE_RETRIEVER_CHUNKS]: capture(chunks) } });
  }
  handleRetrieverError(error: unknown, runId: string): void { this.end(runId, { error }); }

  // ----- LLMs -----

  private llmStart(llm: Serialized, runId: string, parentRunId: string | undefined, tags: string[] | undefined, metadata: Meta, params: Record<string, any> | undefined, input: unknown): void {
    const call = requestToCall(metadata, params);
    const base = stepName(llm, undefined, "llm");
    this.start(call.model ? `${base}: ${call.model}` : base, "llm", runId, parentRunId, tags, metadata, llmAttributes(call, capture(input)));
  }

  handleChatModelStart(llm: any, messages: any[][], runId: string, parentRunId?: string, extraParams?: Record<string, any>, tags?: string[], metadata?: Meta): void {
    this.llmStart(llm, runId, parentRunId, tags, metadata, extraParams?.invocation_params ?? extraParams, capturesContent() ? messageDicts(messages) : undefined);
  }
  handleLLMStart(llm: any, prompts: string[], runId: string, parentRunId?: string, extraParams?: Record<string, any>, tags?: string[], metadata?: Meta): void {
    this.llmStart(llm, runId, parentRunId, tags, metadata, extraParams?.invocation_params ?? extraParams, prompts.map((content) => ({ role: "user", content })));
  }
  handleLLMEnd(output: any, runId: string): void {
    let attributes: Attributes | undefined;
    try {
      attributes = llmAttributes(responseToCall(output), undefined, capturesContent() ? capture(generationDicts(output)) : undefined);
    } catch { /* an unexpectedly shaped response must not lose the span */ }
    this.end(runId, { attributes });
  }
  handleLLMError(error: unknown, runId: string): void { this.end(runId, { error }); }
}
