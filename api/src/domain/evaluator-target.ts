/** Objetivo de pass rate de un evaluador (ADR-106): una decisión sobre el evaluador, no sobre la rúbrica de anotación. Lógica pura. */
import { ValidationError } from "@/domain/errors";

export interface EvaluatorTarget {
  experimentId: string;
  /** Nombre del evaluador tal como llega en los scores (`attack_resisted`...); es su identidad. */
  evaluatorName: string;
  /** Fracción 0-1 de items que deben pasar. */
  targetPassRate: number;
  updatedBy: string | null;
  updatedAt: string;
}

const NAME_MAX = 200;

/** Normaliza el nombre del evaluador. Lanza `ValidationError` si está vacío o es demasiado largo. */
export function validateEvaluatorName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0 || name.length > NAME_MAX) {
    throw new ValidationError("Invalid evaluator target", { evaluatorName: `must be 1-${NAME_MAX} characters` });
  }
  return name;
}

/** El objetivo es una fracción mayor que 0 y como máximo 1 (1-100 % en la UI). */
export function validateTargetPassRate(target: number): number {
  if (!(Number.isFinite(target) && target > 0 && target <= 1)) {
    throw new ValidationError("Invalid evaluator target", { targetPassRate: "must be greater than 0 and at most 1" });
  }
  return target;
}
