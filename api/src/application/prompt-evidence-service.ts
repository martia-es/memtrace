import type { TenantScope } from "@/domain/tenant";
import type { PromptEvidenceRepository } from "@/application/ports/prompt-evidence-repository";
import { buildPromptEvidence, type PromptEvidence } from "@/domain/prompt-evidence";
import { resolveTimeRange } from "@/domain/time-range";

/**
 * Evidencia por versión de un prompt (ADR-069): coste, latencia, errores por causa, feedback y scores de las trazas que
 * usaron cada versión. La ruta ya comprobó que el prompt pertenece al agente y que quien pregunta puede leer sus datos.
 */
export class PromptEvidenceService {
  constructor(
    private readonly repository: PromptEvidenceRepository,
    private readonly now: () => number = Date.now,
  ) {}

  async forPrompt(promptName: string, scope: TenantScope, input: { from?: Date; to?: Date }): Promise<PromptEvidence> {
    const range = resolveTimeRange(input, this.now());
    const rows = await this.repository.rowsFor({ ...range, scope, promptName });
    return buildPromptEvidence(rows, range);
  }
}
