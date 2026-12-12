import type { IncomingMessage, ServerResponse } from "node:http";
import { withPromptOverride } from "../../../application/prompts/overrides.js";
import { settings } from "../../../application/settings.js";
import { PROMPT_OVERRIDE_HEADER, isOverrideToken } from "../../../domain/prompt.js";
import { promptRegistry } from "./registry.js";

/**
 * Runs `fn` as if MemTrace's playground had asked for it: `compile()` inside it uses the version `token` grants. Needs
 * `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`; otherwise (or with a token MemTrace does not recognize) it changes nothing.
 */
export async function override<T>(token: string | undefined | null, fn: () => T | Promise<T>): Promise<T> {
  if (settings.allowPromptOverride && isOverrideToken(token)) await promptRegistry().prefetchOverride(token);
  return withPromptOverride(settings.allowPromptOverride && isOverrideToken(token) ? token : undefined, fn);
}

/** Reads the playground header from a request's headers (Node `IncomingHttpHeaders` or a Fetch `Headers`). */
export function overrideTokenOf(headers: Headers | IncomingMessage["headers"]): string | undefined {
  const raw = headers instanceof Headers ? headers.get(PROMPT_OVERRIDE_HEADER) : headers[PROMPT_OVERRIDE_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isOverrideToken(value) ? value : undefined;
}

/**
 * Express / Connect / Node `http` middleware that lets MemTrace's playground test a prompt version in this agent (ADR-071).
 * It does nothing unless `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`. Mount it after the body parser; with other frameworks
 * wrap the handling of the request in `prompts.override(prompts.overrideTokenOf(headers), ...)`.
 */
export function promptOverrideMiddleware() {
  return (req: IncomingMessage, _res: ServerResponse, next: (error?: unknown) => void): void => {
    const token = settings.allowPromptOverride ? overrideTokenOf(req.headers) : undefined;
    if (!token) return next();
    override(token, () => next()).catch((error) => next(error));
  };
}
