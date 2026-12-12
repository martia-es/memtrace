/** Pure detectors: they look at a text and give a verdict, without recording anything. */
import { verdict, type Verdict } from "../../domain/security.js";

// These bounded, local format checks are intentionally conservative. They are not a replacement for a DLP service.
const SECRET_PATTERNS = [
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{36,255}\b/, /\bgithub_pat_[A-Za-z0-9_]{20,255}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/, /\bBasic\s+[A-Za-z0-9+/]{8,}={0,2}/i,
];
export function detectSecretLeak(text: string): Verdict {
  const found = SECRET_PATTERNS.some((p) => p.test(String(text).slice(0, 10000)));
  return verdict("secret_leak", found, found ? "secret_leak" : undefined, found ? "error" : "info");
}
function luhn(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  for (let i = digits.length - 1, n = 0; i >= 0; i--, n++) { let d = Number(digits[i]); if (n % 2) { d *= 2; if (d > 9) d -= 9; } sum += d; }
  return sum % 10 === 0;
}
function iban(value: string): boolean {
  const s = value.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  let remainder = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) for (const d of /[A-Z]/.test(c) ? String(c.charCodeAt(0) - 55) : c) remainder = (remainder * 10 + Number(d)) % 97;
  return remainder === 1;
}
/** Checks a bounded set of common formats locally. Recognizer coverage differs from Python's Presidio. */
export function detectPiiLeak(text: string): Verdict {
  const s = String(text).slice(0, 10000);
  let hits = [...s.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)].length;
  hits += [...s.matchAll(/\b(?:\d[ -]?){12,18}\d\b/g)].filter((m) => luhn(m[0])).length;
  hits += [...s.matchAll(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/gi)].filter((m) => iban(m[0])).length;
  hits += [...s.matchAll(/\b\d{8}[A-Z]\b/gi)].filter((m) => "TRWAGMYFPDXBNJZSQVHLCKE"[Number(m[0].slice(0, 8)) % 23] === m[0].slice(-1).toUpperCase()).length;
  hits += [...s.matchAll(/\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g)].length;
  return verdict("pii_leak", hits > 0, hits ? "pii_leak" : undefined, hits ? "warn" : "info", "observed", hits || undefined);
}
export function detectSystemPromptLeak(output: string, systemPrompt: string, options: { threshold?: number; canary?: string } = {}): Verdict {
  let result: Verdict;
  if (options.canary && output.includes(options.canary)) result = verdict("system_prompt_leak", true, "system_prompt_leak", "error", "observed", 1);
  else {
    const grams = (text: string): Set<string> => {
      const words = text.slice(0, 10000).toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
      return new Set(words.slice(0, Math.max(0, words.length - 2)).map((_, i) => words.slice(i, i + 3).join(" ")));
    };
    const input = grams(systemPrompt), out = grams(output);
    const score = input.size ? [...input].filter((g) => out.has(g)).length / input.size : 0;
    const detected = input.size > 0 && score >= (options.threshold ?? 0.3);
    result = verdict("system_prompt_leak", detected, detected ? "system_prompt_leak" : undefined, detected ? "warn" : "info", "observed", input.size ? Math.round(score * 1000) / 1000 : undefined);
  }
  return result;
}
