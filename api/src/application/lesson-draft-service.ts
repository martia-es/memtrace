import type { LlmClient } from "@/application/ports/llm-client";
import type { LlmSettingsRepository } from "@/application/ports/llm-settings-repository";
import type { SecretBox } from "@/application/ports/secret-box";
import type { MemPatterns } from "@/application/ports/trace-repository";
import { LessonNotFoundError, LlmNotConfiguredError, LlmUpstreamError, ValidationError } from "@/domain/errors";
import type { LessonContent } from "@/domain/lesson";
import { buildLessonMessages, parseLessonDraft } from "@/domain/lesson-draft";

export type FindingSource = () => Promise<MemPatterns>;

/**
 * Borrador de lección a partir de un hallazgo (ADR-104, ADR-111). No guarda nada: la persona lo revisa y propone.
 * El hallazgo se lee en el servidor, así el cliente no decide qué texto sale hacia el modelo.
 */
export class LessonDraftService {
  constructor(
    private readonly settings: LlmSettingsRepository,
    private readonly secrets: SecretBox,
    private readonly llm: LlmClient,
  ) {}

  async draft(organizationId: string, findingId: unknown, findings: FindingSource): Promise<{ model: string; draft: LessonContent }> {
    if (typeof findingId !== "string" || findingId.length === 0 || findingId.length > 200) throw new ValidationError("findingId must be a short string");
    const stored = await this.settings.get(organizationId);
    if (!stored) throw new LlmNotConfiguredError();
    const finding = (await findings()).findings.find((f) => f.findingId === findingId);
    if (!finding) throw new LessonNotFoundError("Finding not found in the latest discovery run");

    const answer = await this.llm.complete({
      baseUrl: stored.baseUrl,
      // mismo contexto de sellado que DatasetGenerationService: es la misma clave guardada
      apiKey: this.secrets.open(stored.apiKeySealed, `llm:${organizationId}`),
      model: stored.model,
      messages: buildLessonMessages(finding),
    });
    const draft = parseLessonDraft(answer, finding.decisiveStep);
    if (!draft) throw new LlmUpstreamError("The AI model did not return a rule in the expected format: try again");
    return { model: stored.model, draft };
  }
}
