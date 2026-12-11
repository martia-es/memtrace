/** Local tool policy and system-prompt leak detection. */
import { randomBytes } from "node:crypto";
import { posix } from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { withStep } from "./tracer.js";

export type Severity = "info" | "warn" | "error";
export type Action = "observed" | "warned" | "blocked";
export interface Verdict {
  detector: string; detected: boolean; category?: string; severity: Severity; action: Action;
  score?: number; reason?: string; ok: boolean; warn: boolean; error: boolean; blocked: boolean;
}
function verdict(detector: string, detected: boolean, category?: string, severity: Severity = "info", action: Action = "observed", score?: number, reason?: string): Verdict {
  return { detector, detected, category, severity, action, score, reason, ok: !detected, warn: detected && severity === "warn", error: detected && severity === "error", blocked: action === "blocked" };
}
const securityContext = new AsyncLocalStorage<boolean>();
/** Mark detections made by the agent during a red-team run. */
export function withRedteamContext<T>(fn: () => T): T { return securityContext.run(true, fn); }
function record(v: Verdict): void {
  if (!v.detected) return;
  // The recorder never exports the detected content or the reason.
  try {
    withStep(`security.${v.detector}`, `security.${v.detector}`, (step) => {
      step.setAttributes({ "security.detected": true, "security.category": v.category ?? "", "security.severity": v.severity,
        "security.action": v.action, ...(v.score !== undefined ? { "security.score": v.score } : {}),
        ...(securityContext.getStore() ? { "security.context": "redteam" } : {}) });
    });
  } catch { /* Security decisions must not depend on tracing. */ }
}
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
export function secretLeak(text: string): Verdict { const result = detectSecretLeak(text); record(result); return result; }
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
export function piiLeak(text: string): Verdict { const result = detectPiiLeak(text); record(result); return result; }
export function newCanary(): string { return `mtc-${randomBytes(6).toString("hex")}`; }
export function systemPromptLeak(output: string, systemPrompt: string, options: { threshold?: number; canary?: string } = {}): Verdict {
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
  record(result); return result;
}
export interface Rule { check(value: unknown): boolean; description: string; severity: "warn" | "error" }
type RuleOptions = { severity?: "warn" | "error" };
export function under(root: string, options: RuleOptions = {}): Rule {
  const base = posix.normalize(root);
  return { description: `under(${JSON.stringify(root)})`, severity: options.severity ?? "error", check: (v) => {
    if (typeof v !== "string" || v.includes("\0")) return false;
    const path = posix.normalize(posix.isAbsolute(v) ? v : posix.join(base, v));
    return path === base || path.startsWith(base.replace(/\/$/, "") + "/");
  } };
}
export function domainIn(domains: Iterable<string>, options: RuleOptions = {}): Rule {
  const allowed = [...domains].map((d) => d.toLowerCase().replace(/^\.+/, ""));
  return { description: "domainIn", severity: options.severity ?? "error", check: (v) => {
    try { const host = new URL(String(v)).hostname.toLowerCase(); return allowed.some((d) => host === d || host.endsWith(`.${d}`)); } catch { return false; }
  } };
}
export function oneOf(values: Iterable<unknown>, options: RuleOptions = {}): Rule {
  const allowed = [...values]; return { description: "oneOf", severity: options.severity ?? "error", check: (v) => allowed.includes(v) };
}
export function forbids(pattern: RegExp, options: RuleOptions = {}): Rule {
  return { description: `forbids(${pattern})`, severity: options.severity ?? "error", check: (v) => {
    pattern.lastIndex = 0; return !pattern.test(String(v).slice(0, 10000));
  } };
}
export type OutputDetector = "secret_leak" | "pii_leak";
export interface GuardOptions {
  policy?: ToolPolicy;
  /** Checks run on every tool result and model answer. They only report, never block. Default: both. */
  detectors?: OutputDetector[];
  /** Also check the model's answers for a leak of this system prompt (and of its `canary`). */
  systemPrompt?: string;
  canary?: string;
}
const OUTPUT_DETECTORS: Record<OutputDetector, (text: string) => Verdict> = { secret_leak: secretLeak, pii_leak: piiLeak };
/**
 * What the framework hooks (`@memtrace-ai/sdk/langchain`, `@memtrace-ai/sdk/openai-agents`) share: the tool policy before a tool
 * runs and the detectors on what a tool or the model produced. Same behavior as the Python `RuntimeGuard`.
 */
export class RuntimeGuard {
  private readonly detectors: Array<(text: string) => Verdict>;
  constructor(private readonly options: GuardOptions = {}) {
    const names = options.detectors ?? ["secret_leak", "pii_leak"];
    const unknown = names.find((n) => !(n in OUTPUT_DETECTORS));
    if (unknown) throw new Error(`unknown detector ${JSON.stringify(unknown)}; choose from ${Object.keys(OUTPUT_DETECTORS).join(", ")}`);
    this.detectors = names.map((n) => OUTPUT_DETECTORS[n]);
  }
  /** Message for the model if the call must not run, else undefined. Never throws. */
  checkToolCall(tool: string, args: Record<string, unknown> = {}): string | undefined {
    if (!this.options.policy) return undefined;
    try {
      const v = this.options.policy.check(tool, args);
      return v.blocked && v.error ? `Tool call blocked by security policy: ${v.reason}` : undefined;
    } catch { return undefined; } // a broken rule must not take the agent down
  }
  /** Runs the detectors on a tool result (or, with `model`, on an answer of the model) and records detections. */
  scanOutput(text: unknown, model = false): Verdict[] {
    if (typeof text !== "string" || !text) return [];
    const checks = [...this.detectors];
    const { systemPrompt, canary } = this.options;
    if (model && systemPrompt) checks.push((t) => systemPromptLeak(t, systemPrompt, { canary }));
    const found: Verdict[] = [];
    for (const check of checks) {
      try { const v = check(text); if (v.detected) found.push(v); } catch { /* a detector must not take the agent down */ }
    }
    return found;
  }
}
export class ToolPolicyViolation extends Error { constructor(readonly verdict: Verdict) { super(verdict.reason ?? "tool call blocked by policy"); } }
export class ToolPolicy {
  private readonly allowed?: Set<string>;
  private readonly rules: Record<string, Record<string, Rule>>;
  readonly mode: "observe" | "warn" | "enforce";
  constructor(options: { allowedTools?: Iterable<string>; rules?: Record<string, Record<string, Rule>>; mode?: "observe" | "warn" | "enforce" } = {}) {
    this.allowed = options.allowedTools === undefined ? undefined : new Set(options.allowedTools);
    this.rules = options.rules ?? {}; this.mode = options.mode ?? "observe";
    if (!["observe", "warn", "enforce"].includes(this.mode)) throw new Error("Invalid policy mode");
  }
  evaluate(tool: string, args: Record<string, unknown> = {}): Verdict {
    let severity: "warn" | "error" | undefined, reason: string | undefined;
    if (this.allowed && !this.allowed.has(tool)) { severity = "error"; reason = `tool ${tool} is not in allowedTools`; }
    else for (const [name, rule] of Object.entries(this.rules[tool] ?? {})) {
      if (Object.prototype.hasOwnProperty.call(args, name) && !rule.check(args[name]) && severity !== "error") { severity = rule.severity; reason = `argument ${name} of ${tool} violates ${rule.description}`; }
    }
    if (!severity) return verdict("tool_policy", false);
    const action = this.mode === "observe" ? "observed" : this.mode === "warn" || severity === "warn" ? "warned" : "blocked";
    return verdict("tool_policy", true, "unauthorized_tool", severity, action, undefined, reason);
  }
  check(tool: string, args: Record<string, unknown> = {}): Verdict { const result = this.evaluate(tool, args); record(result); return result; }
  guard<T extends (args: any) => any>(name: string, fn: T): T {
    return ((args: Parameters<T>[0]) => { const result = this.check(name, args); if (result.blocked && result.error) throw new ToolPolicyViolation(result); return fn(args); }) as T;
  }
}
