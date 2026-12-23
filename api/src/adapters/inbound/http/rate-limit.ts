import { createHash } from "node:crypto";
import { getApiRateLimit } from "@/dependency-container";
import { problem } from "./problem";

export function tooManyRequests(retryAfterSeconds: number): Response {
  const response = problem(429, "Too Many Requests", `Rate limit exceeded. Retry in ${retryAfterSeconds} s`);
  response.headers.set("Retry-After", String(retryAfterSeconds));
  return response;
}

const answer = (retryAfter: number | null) => (retryAfter === null ? null : tooManyRequests(retryAfter));

export async function limitUser(userId: string): Promise<Response | null> {
  return answer(await getApiRateLimit().hit("caller", `user:${userId}`));
}

/** La clave nunca llega a Redis: solo su huella. */
export async function limitApiKey(apiKey: string): Promise<Response | null> {
  return answer(await getApiRateLimit().hit("caller", `key:${createHash("sha256").update(apiKey).digest("hex").slice(0, 32)}`));
}

/** Llamar SOLO después de comprobar que quien pide pertenece a la organización: si no, cualquiera podría agotar la cuota ajena. */
export async function limitOrganization(organizationId: string): Promise<Response | null> {
  return answer(await getApiRateLimit().hit("organization", organizationId));
}

export async function limitExpensive(userId: string): Promise<Response | null> {
  return answer(await getApiRateLimit().hit("expensive", userId));
}

/**
 * IP de quien llama. Cada proxy de confianza añade a `X-Forwarded-For` la dirección que ve, así que la real es la que está
 * `API_TRUSTED_PROXY_HOPS` posiciones desde el final; lo que quede a la izquierda lo puede escribir cualquiera.
 */
export function clientIp(request: Request): string {
  const hops = Math.max(Number.parseInt(process.env.API_TRUSTED_PROXY_HOPS ?? "1", 10) || 1, 1);
  const chain = (request.headers.get("x-forwarded-for") ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  return chain[Math.max(chain.length - hops, 0)] ?? "unknown";
}

/** Rutas sin sesión: cuenta todas las peticiones de una IP. */
export async function limitAnonymous(request: Request): Promise<Response | null> {
  return answer(await getApiRateLimit().hit("anonymous", clientIp(request)));
}

/** Rutas con credencial propia: corta antes de comprobarla a la IP que ya ha fallado demasiado. */
export async function rejectedTooOften(request: Request): Promise<Response | null> {
  return answer(await getApiRateLimit().blocked("anonymous", clientIp(request)));
}

/** Apunta una credencial rechazada. Solo estas cuentan: un cliente con credencial válida no gasta cupo por IP. */
export async function countRejected(request: Request): Promise<void> {
  await getApiRateLimit().hit("anonymous", clientIp(request));
}
