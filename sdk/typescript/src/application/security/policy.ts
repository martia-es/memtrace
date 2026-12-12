import { ToolPolicyViolation, verdict, type Rule, type Verdict } from "../../domain/security.js";
import { record } from "./recorder.js";

/** Which tools an agent may call and with which arguments. */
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
