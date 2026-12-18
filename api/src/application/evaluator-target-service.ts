import type { EvaluatorTargetRepository } from "@/application/ports/evaluator-target-repository";
import type { EvaluatorTarget } from "@/domain/evaluator-target";
import { validateEvaluatorName, validateTargetPassRate } from "@/domain/evaluator-target";

/** Casos de uso de los objetivos de evaluador (ADR-108). La autorización (`evaluator:manage`) se comprueba en la ruta. */
export class EvaluatorTargetService {
  constructor(private readonly targets: EvaluatorTargetRepository) {}

  list(experimentId: string): Promise<EvaluatorTarget[]> {
    return this.targets.list(experimentId);
  }

  async set(experimentId: string, evaluatorName: string, targetPassRate: number, userId: string): Promise<EvaluatorTarget> {
    return this.targets.set(experimentId, validateEvaluatorName(evaluatorName), validateTargetPassRate(targetPassRate), userId);
  }

  async remove(experimentId: string, evaluatorName: string): Promise<boolean> {
    return this.targets.remove(experimentId, validateEvaluatorName(evaluatorName));
  }
}
