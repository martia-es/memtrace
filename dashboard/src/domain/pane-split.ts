/**
 * Reparto de anchura entre el panel izquierdo y el derecho de la vista técnica. El valor es la fracción que ocupa el
 * izquierdo (0-1): así sobrevive a cambios de ancho del panel contenedor. Funciones puras, sin DOM.
 */
export const DEFAULT_SPLIT = 0.4;
export const MIN_PANE_PX = 260;
export const KEY_STEP_PX = 16;

/** Limita la fracción para que ninguno de los dos lados baje de `MIN_PANE_PX` (si no caben, reparte a partes iguales). */
export function clampSplit(split: number, totalPx: number): number {
  if (!Number.isFinite(split)) return DEFAULT_SPLIT;
  if (totalPx <= 2 * MIN_PANE_PX) return 0.5;
  const min = MIN_PANE_PX / totalPx;
  return Math.min(Math.max(split, min), 1 - min);
}

/** Lee la fracción guardada; cualquier valor ausente o inservible vuelve al reparto por defecto. */
export function parseSplit(raw: string | null): number {
  const n = Number(raw);
  return raw !== null && Number.isFinite(n) && n > 0 && n < 1 ? n : DEFAULT_SPLIT;
}

/** Nueva fracción al mover el divisor `deltaPx` píxeles (positivo = el izquierdo crece). */
export function moveSplit(split: number, deltaPx: number, totalPx: number): number {
  return totalPx > 0 ? clampSplit(split + deltaPx / totalPx, totalPx) : split;
}
