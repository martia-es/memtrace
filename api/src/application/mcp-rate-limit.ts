import { RateLimiter, type RateDecision } from "@/application/rate-limiter";

/** Peticiones por minuto y por token de acceso que admite `/api/mcp` si no se configura otra cosa. */
export const DEFAULT_MCP_LIMIT_PER_MINUTE = 120;

/**
 * Límite de uso de `/api/mcp` (ADR-110): una ventana de un minuto por token de acceso, para que un cliente en bucle no
 * agote la API ni afecte a los demás tokens de la misma persona. Vive en memoria de cada réplica (ver `RateLimiter`).
 */
export function createMcpRateLimit(limitPerMinute: number, now?: () => number): (tokenId: string) => RateDecision {
  const limiter = new RateLimiter(limitPerMinute, 60_000, now);
  return (tokenId) => limiter.hit(tokenId);
}

/** Lee `MCP_RATE_LIMIT_PER_MINUTE`; un valor ausente o no válido deja el de por defecto. */
export function mcpLimitFromEnv(raw: string | undefined): number {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 ? value : DEFAULT_MCP_LIMIT_PER_MINUTE;
}
