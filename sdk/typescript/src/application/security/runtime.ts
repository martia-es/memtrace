import type { Verdict } from "../../domain/security.js";
import type { ToolPolicy } from "./policy.js";
import { piiLeak, secretLeak, systemPromptLeak } from "./recorder.js";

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
