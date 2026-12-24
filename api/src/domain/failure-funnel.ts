/**
 * Embudo «de fallo a corrección» de un agente (M12): fallidas → revisadas → en un dataset → corregidas. Cada paso es un
 * subconjunto del anterior: llevar un fallo a un dataset cuenta como revisarlo. Lógica pura.
 */
import { isLowScore, type FailureReason } from "./prompt-failure";

export type FunnelStage = "failed" | "reviewed" | "in_dataset" | "fixed";
export const FUNNEL_STAGES: FunnelStage[] = ["failed", "reviewed", "in_dataset", "fixed"];

export interface FunnelFailure {
  traceId: string;
  startTimeUs: number;
  input: string | null;
  reasons: FailureReason[];
  /** el paso más avanzado al que ha llegado */
  stage: FunnelStage;
}

export interface FunnelSignals {
  /** una persona la puntuó */
  rated: boolean;
  /** datasets (versión actual) que tienen un item sacado de esta traza */
  datasetIds: string[];
  /** por dataset: si su item pasó en la última evaluación; sin entrada = todavía no evaluado */
  passed: ReadonlyMap<string, boolean>;
}

export function stageOf(signals: FunnelSignals): FunnelStage {
  if (signals.datasetIds.length > 0) return signals.datasetIds.every((id) => signals.passed.get(id) === true) ? "fixed" : "in_dataset";
  return signals.rated ? "reviewed" : "failed";
}

/** Cuántos fallos han llegado al menos a cada paso. */
export function countStages(failures: Array<{ stage: FunnelStage }>): Record<FunnelStage, number> {
  const counts: Record<FunnelStage, number> = { failed: 0, reviewed: 0, in_dataset: 0, fixed: 0 };
  for (const f of failures) for (const stage of FUNNEL_STAGES.slice(0, FUNNEL_STAGES.indexOf(f.stage) + 1)) counts[stage] += 1;
  return counts;
}

/** Un item de run pasa si se ejecutó, tiene algún check y ninguno es bajo. */
export function itemPassed(item: { error: string | null; scores: Array<{ dataType: string; value: string }> }): boolean {
  return !item.error && item.scores.length > 0 && !item.scores.some(isLowScore);
}

/** Clave para reconocer el mismo caso entre un dataset y un run: el JSON de la entrada con las claves ordenadas. */
export function inputKey(input: unknown): string {
  return JSON.stringify(input, (_key, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value,
  ) ?? "";
}
