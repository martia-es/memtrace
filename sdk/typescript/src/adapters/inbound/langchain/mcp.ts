/**
 * Keeps the MCP server name on the tools `@langchain/mcp-adapters` creates (ADR-053): the client knows the server when it loads
 * them but does not keep it. LangChain hands a tool's `metadata` to the callbacks, so the handler reads it from there.
 * Only tools loaded through `MultiServerMCPClient` are covered: the `loadMcpTools` function cannot be wrapped from outside.
 */
export const SERVER_KEY = "memtrace_mcp_server";

const PATCHED = Symbol.for("memtrace.patched");

export function patchMcpClient(prototype: any): void {
  const original = prototype?._loadToolsForServer;
  if (typeof original !== "function" || original[PATCHED]) return;
  const wrapped = async function (this: unknown, serverName: string, ...args: unknown[]) {
    const tools = await original.call(this, serverName, ...args);
    for (const tool of tools ?? []) tool.metadata = { ...tool.metadata, [SERVER_KEY]: serverName };
    return tools;
  };
  (wrapped as any)[PATCHED] = true;
  prototype._loadToolsForServer = wrapped;
}

/** Does nothing if `@langchain/mcp-adapters` is not installed. */
export async function instrumentMcpAdapters(): Promise<void> {
  const name: string = "@langchain/mcp-adapters"; // not a type dependency
  try {
    patchMcpClient((await import(name)).MultiServerMCPClient?.prototype);
  } catch { /* optional dependency */ }
}
