import { ValidationError } from "./errors";

/**
 * Token de acceso personal (ADR-110): deja a la herramienta de una persona (p. ej. su Claude Code vía MCP) leer MemTrace con
 * los permisos de esa persona. Nunca se guarda en claro, solo su hash y un prefijo para reconocerlo en la UI.
 */
export interface AccessToken {
  id: string;
  userId: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

export const ACCESS_TOKEN_PREFIX = "mt_pat_";
export const DEFAULT_TOKEN_DAYS = 90;
export const MAX_TOKEN_DAYS = 365;
export const MAX_ACTIVE_TOKENS_PER_USER = 10;
export const MAX_TOKEN_NAME_CHARS = 80;

export function isAccessTokenFormat(value: string): boolean {
  return value.startsWith(ACCESS_TOKEN_PREFIX) && value.length > ACCESS_TOKEN_PREFIX.length;
}

export function validateTokenName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) throw new ValidationError("name is required", { name: "required" });
  if (name.length > MAX_TOKEN_NAME_CHARS) throw new ValidationError("name is too long", { name: `at most ${MAX_TOKEN_NAME_CHARS} characters` });
  return name;
}

/** Días de vida: por defecto 90, entre 1 y 365. */
export function validateTokenDays(raw: unknown): number {
  if (raw === undefined || raw === null) return DEFAULT_TOKEN_DAYS;
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > MAX_TOKEN_DAYS) {
    throw new ValidationError("expiresInDays is invalid", { expiresInDays: `an integer between 1 and ${MAX_TOKEN_DAYS}` });
  }
  return raw;
}
