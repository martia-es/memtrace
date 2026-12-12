/** Detectors that also record what they found as a `security.*` step. */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import type { Verdict } from "../../domain/security.js";
import { getTracing } from "../../ports/inbound/tracing.js";
import { detectPiiLeak, detectSecretLeak, detectSystemPromptLeak } from "./detectors.js";

const securityContext = new AsyncLocalStorage<boolean>();
/** Mark detections made by the agent during a red-team run. */
export function withRedteamContext<T>(fn: () => T): T { return securityContext.run(true, fn); }
export function record(v: Verdict): void {
  if (!v.detected) return;
  // The recorder never exports the detected content or the reason.
  try {
    getTracing().withStep(`security.${v.detector}`, `security.${v.detector}`, (step) => {
      step.setAttributes({ "security.detected": true, "security.category": v.category ?? "", "security.severity": v.severity,
        "security.action": v.action, ...(v.score !== undefined ? { "security.score": v.score } : {}),
        ...(securityContext.getStore() ? { "security.context": "redteam" } : {}) });
    });
  } catch { /* Security decisions must not depend on tracing. */ }
}
export function secretLeak(text: string): Verdict { const result = detectSecretLeak(text); record(result); return result; }
export function piiLeak(text: string): Verdict { const result = detectPiiLeak(text); record(result); return result; }
export function newCanary(): string { return `mtc-${randomBytes(6).toString("hex")}`; }
export function systemPromptLeak(output: string, systemPrompt: string, options: { threshold?: number; canary?: string } = {}): Verdict {
  const result = detectSystemPromptLeak(output, systemPrompt, options);
  record(result); return result;
}
