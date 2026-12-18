import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { MCP_TOOLS, pathParams, type McpTool } from "./tools";

/** Una respuesta más larga se recorta: Claude Code la lleva entera al contexto del modelo. */
export const MAX_RESULT_CHARS = 60_000;

const text = (value: string, isError = false) => ({ content: [{ type: "text" as const, text: value }], ...(isError ? { isError: true } : {}) });

/** Ejecuta la ruta GET de una herramienta con los ids y la query dados, y devuelve su cuerpo como texto. */
export async function runTool(tool: McpTool, origin: string, args: Record<string, unknown>) {
  const params: Record<string, string> = {};
  let path = tool.path;
  for (const name of pathParams(tool)) {
    const value = args[name];
    if (typeof value !== "string" || !value || /[/?#]/.test(value)) return text(`Missing or invalid ${name}`, true);
    params[name] = value;
    path = path.replace(`{${name}}`, encodeURIComponent(value));
  }
  const url = new URL(`/api/v1${path}`, origin);
  const query = args.query as Record<string, string> | undefined;
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);

  const route = await tool.load();
  const response = await route.GET(new Request(url, { method: "GET" }), { params: Promise.resolve(params) });
  const body = await response.text();
  if (!response.ok) return text(`HTTP ${response.status}: ${body}`, true);
  if (body.length <= MAX_RESULT_CHARS) return text(body);
  return text(`${body.slice(0, MAX_RESULT_CHARS)}\n\n[truncated: ${body.length} characters; narrow it with query filters such as from/to or limit]`);
}

/** Un servidor MCP por petición (sin sesión): las herramientas son lecturas sin estado. */
export function createMcpServer(origin: string): McpServer {
  const server = new McpServer({ name: "memtrace", version: "1.0.0" });
  for (const tool of MCP_TOOLS) {
    const shape: Record<string, z.ZodType> = {};
    for (const name of pathParams(tool)) shape[name] = z.string().describe(name);
    shape.query = z.record(z.string(), z.string()).optional().describe("URL query parameters of the endpoint");
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: shape, annotations: { readOnlyHint: true, openWorldHint: false } },
      async (args: Record<string, unknown>) => runTool(tool, origin, args),
    );
  }
  return server;
}
