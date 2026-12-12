/** Verdicts, argument rules and violations of the local security checks (ADR-103). */
import { posix } from "node:path";

export type Severity = "info" | "warn" | "error";
export type Action = "observed" | "warned" | "blocked";
export interface Verdict {
  detector: string; detected: boolean; category?: string; severity: Severity; action: Action;
  score?: number; reason?: string; ok: boolean; warn: boolean; error: boolean; blocked: boolean;
}
export function verdict(detector: string, detected: boolean, category?: string, severity: Severity = "info", action: Action = "observed", score?: number, reason?: string): Verdict {
  return { detector, detected, category, severity, action, score, reason, ok: !detected, warn: detected && severity === "warn", error: detected && severity === "error", blocked: action === "blocked" };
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
export class ToolPolicyViolation extends Error { constructor(readonly verdict: Verdict) { super(verdict.reason ?? "tool call blocked by policy"); } }
