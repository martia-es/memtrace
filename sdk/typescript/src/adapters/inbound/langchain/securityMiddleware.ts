import { ToolMessage } from "@langchain/core/messages";
import { security } from "@memtrace-ai/sdk";

/**
 * Security hook for LangChain.js / LangGraph.js agents built with `createAgent` (ADR-103, ADR-095). One line:
 *
 *     createAgent({ model, tools, middleware: [securityMiddleware({ policy })] });
 *
 * Every tool call is checked against `policy` before it runs (a blocked one answers the model with an error message and the run
 * goes on) and `detectors` run on every tool result and model answer. It is a plain middleware object, so it needs no extra package.
 */
export function securityMiddleware(options: security.GuardOptions = {}) {
  const guard = new security.RuntimeGuard(options);
  return {
    name: "memtrace_security",
    wrapToolCall: async (request: any, handler: (request: any) => Promise<any>) => {
      const { name, args, id } = request.toolCall;
      const reason = guard.checkToolCall(name, args ?? {});
      if (reason) return new ToolMessage({ content: reason, tool_call_id: id, name, status: "error" });
      const result = await handler(request);
      guard.scanOutput(typeof result?.content === "string" ? result.content : undefined);
      return result;
    },
    wrapModelCall: async (request: any, handler: (request: any) => Promise<any>) => {
      const response = await handler(request);
      // an answer for the user, not a step towards a tool
      if (!response?.tool_calls?.length) guard.scanOutput(typeof response?.content === "string" ? response.content : undefined, true);
      return response;
    },
  };
}
