import { countRejected, rejectedTooOften } from "@/adapters/inbound/http/rate-limit";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { mcpCaller } from "@/adapters/inbound/http/mcp-caller";
import { problem } from "@/adapters/inbound/http/problem";
import { createMcpServer } from "@/adapters/inbound/mcp/server";
import { createMcpRateLimit, mcpLimitFromEnv } from "@/application/mcp-rate-limit";
import { getAccessTokens } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Una ventana por token; el límite se cambia con `MCP_RATE_LIMIT_PER_MINUTE`. */
const checkRate = createMcpRateLimit(mcpLimitFromEnv(process.env.MCP_RATE_LIMIT_PER_MINUTE));

/**
 * Servidor MCP de MemTrace (ADR-110), de solo lectura. Se autentica con un token de acceso personal
 * (`Authorization: Bearer mt_pat_…`) y ejecuta cada herramienta como esa persona. Sin sesión: un servidor por petición.
 */
export async function POST(request: Request) {
  const blocked = await rejectedTooOften(request);
  if (blocked) return blocked;
  const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const found = bearer ? await getAccessTokens().authenticate(bearer) : null;
  if (!found) {
    await countRejected(request);
    const response = problem(401, "Unauthorized", "A valid MemTrace access token is required (Authorization: Bearer mt_pat_…)");
    response.headers.set("WWW-Authenticate", 'Bearer realm="memtrace"');
    return response;
  }
  const decision = checkRate(found.tokenId);
  if (!decision.allowed) {
    const response = problem(429, "Too Many Requests", "MCP rate limit exceeded for this access token; retry later");
    response.headers.set("Retry-After", String(decision.retryAfterSeconds));
    return response;
  }
  const server = createMcpServer(new URL(request.url).origin);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return mcpCaller.run(found.user, () => transport.handleRequest(request));
}

/** Sin flujo de eventos del servidor ni sesiones: solo POST. */
function methodNotAllowed() {
  const response = problem(405, "Method Not Allowed", "This MCP server only accepts POST");
  response.headers.set("Allow", "POST");
  return response;
}
export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
