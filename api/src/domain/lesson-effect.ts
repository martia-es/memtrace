/**
 * ¿Funciona una regla de Mem? (Fase 2.4). Se compara la tasa del fallo que la originó antes y después de activarla, por entorno.
 * Una regla funciona si la tasa baja al menos a la mitad. Nunca se apaga sola: la decisión es de una persona.
 */
export const EFFECT_MIN_SAMPLE = 30;
export const EFFECT_BASELINE_DAYS = 30;
/** La tasa con la regla tiene que ser como mucho esta fracción de la de antes. */
export const EFFECT_TARGET_RATIO = 0.5;

export type LessonEffectStatus = "measuring" | "working" | "not_working" | "unmeasured";

export interface FailureCause {
  step: string;
  error: string;
  /** falló sin que ningún paso diera error */
  silent: boolean;
}

export interface FailureCount {
  total: number;
  failed: number;
}

export interface DailyFailureCount extends FailureCount {
  day: string;
}

export const failureRate = (c: FailureCount): number => (c.total === 0 ? 0 : c.failed / c.total);

export function effectStatus(before: FailureCount | null, after: FailureCount): LessonEffectStatus {
  if (!before || before.total === 0 || before.failed === 0) return "unmeasured";
  if (after.total < EFFECT_MIN_SAMPLE) return "measuring";
  return failureRate(after) <= failureRate(before) * EFFECT_TARGET_RATIO ? "working" : "not_working";
}
