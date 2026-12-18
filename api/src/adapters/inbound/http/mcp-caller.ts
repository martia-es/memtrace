import { AsyncLocalStorage } from "node:async_hooks";
import type { User } from "@/domain/identity";

/**
 * La persona en cuyo nombre se ejecuta una llamada del MCP (ADR-110). Solo `/api/mcp` lo rellena, tras validar su token de
 * acceso; `requireUser` lo lee antes de mirar la cookie de sesión. Así el token solo vale en el MCP, que solo ejecuta lecturas,
 * y nunca llega a las rutas de escritura.
 */
export const mcpCaller = new AsyncLocalStorage<User>();
