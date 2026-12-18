import type { EvaluatorTarget } from "@/domain/evaluator-target";

/** Almacén de objetivos por evaluador (ADR-108). PostgreSQL: bajo volumen y transaccional, igual que las score configs. */
export interface EvaluatorTargetRepository {
  list(experimentId: string): Promise<EvaluatorTarget[]>;
  /** Crea o reemplaza el objetivo del evaluador en ese experimento. */
  set(experimentId: string, evaluatorName: string, targetPassRate: number, userId: string): Promise<EvaluatorTarget>;
  /** Quita el objetivo propio (vuelve al valor por defecto). Devuelve false si no había ninguno. */
  remove(experimentId: string, evaluatorName: string): Promise<boolean>;
}
