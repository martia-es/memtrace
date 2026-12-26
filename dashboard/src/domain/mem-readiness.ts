import type { MemReadinessResponse } from "@contract";

export type ReadinessState = "ok" | "warn" | "bad";
export type ReadinessId = "conversations" | "environment" | "signals" | "analysis" | "model";

/** Desde esta parte de conversaciones con señal se da por bueno. */
export const SIGNAL_TARGET = 0.5;

export function signalShare(r: MemReadinessResponse): number {
  return r.conversations === 0 ? 0 : r.withSignal / r.conversations;
}

export function readinessRows(r: MemReadinessResponse): Array<{ id: ReadinessId; state: ReadinessState }> {
  const share = signalShare(r);
  return [
    { id: "conversations", state: r.conversations > 0 ? "ok" : "bad" },
    { id: "environment", state: r.environments.length > 0 ? "ok" : "bad" },
    { id: "signals", state: share >= SIGNAL_TARGET ? "ok" : share > 0 ? "warn" : "bad" },
    { id: "analysis", state: r.lastAnalysisAt ? "ok" : "bad" },
    { id: "model", state: r.aiModelConfigured ? "ok" : "bad" },
  ];
}
