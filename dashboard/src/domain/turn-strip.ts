import type { TraceDetailResponse } from "@contract";
import { conversationTurns } from "./review-thread";
import { traceThread } from "./trace-thread";

/** Estado de la barra de un turno en la tira: error, lento (por encima del P90 de la conversación) o normal. */
export type TurnState = "ok" | "slow" | "error";

/** Con menos turnos que esto, «lento» no significa nada: ninguno se marca. */
export const MIN_TURNS_FOR_SLOW = 5;

/** Duración por encima de la cual un turno es lento: el P90 (rango más próximo) de la conversación; null si hay pocos turnos. */
export function slowThresholdMs(turns: Pick<TraceDetailResponse, "durationMs">[]): number | null {
  if (turns.length < MIN_TURNS_FOR_SLOW) return null;
  const sorted = turns.map((t) => t.durationMs).sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.9) - 1] ?? null;
}

export function turnState(turn: Pick<TraceDetailResponse, "status" | "durationMs">, thresholdMs: number | null): TurnState {
  if (turn.status === "error") return "error";
  return thresholdMs !== null && turn.durationMs > thresholdMs ? "slow" : "ok";
}

/** Pregunta del usuario en ese turno (su último mensaje), o null si la traza no guardó contenido. */
export function turnQuestion(turn: Pick<TraceDetailResponse, "roots">): string | null {
  const users = conversationTurns(traceThread(turn.roots)).filter((t) => t.kind === "user");
  const last = users.at(-1);
  return last && last.kind === "user" && last.text.trim() ? last.text.trim() : null;
}

/** Altura de la barra (0–1) respecto al turno más largo; nunca por debajo de `floor` para que siempre se vea. */
export const barHeight = (durationMs: number, maxMs: number, floor = 0.12): number => (maxMs <= 0 ? floor : Math.max(floor, Math.min(1, durationMs / maxMs)));
