import type { IdentityRepository } from "@/application/ports/identity-repository";
import type { LlmClient } from "@/application/ports/llm-client";
import type { LlmSettingsRepository } from "@/application/ports/llm-settings-repository";
import type { SecretBox } from "@/application/ports/secret-box";
import { buildGenerationMessages, MAX_SEED_CHARS, parseGeneratedItems, type SeedExample } from "@/domain/dataset-generation";
import type { GeneratedFrom } from "@/domain/dataset-origin";
import { LlmNotConfiguredError, LlmUpstreamError, ValidationError } from "@/domain/errors";
import type { DatasetItem, DatasetVersion } from "@/domain/identity";

export interface LlmSettingsView {
  configured: boolean;
  baseUrl: string | null;
  model: string | null;
  updatedAt: string | null;
}

const keyContext = (organizationId: string) => `llm:${organizationId}`;

/**
 * Ejemplos similares generados con el LLM de la organización (ADR-111). Generar no guarda nada: la persona revisa y
 * solo lo aceptado entra, como UNA versión nueva. El origen lo escribe siempre el servidor.
 * La autorización y la pertenencia del dataset al experimento las comprueba la ruta.
 */
export class DatasetGenerationService {
  constructor(
    private readonly identity: IdentityRepository,
    private readonly settings: LlmSettingsRepository,
    private readonly secrets: SecretBox,
    private readonly llm: LlmClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Nunca devuelve la clave, ni cifrada. */
  async getSettings(organizationId: string): Promise<LlmSettingsView> {
    const stored = await this.settings.get(organizationId);
    return { configured: !!stored, baseUrl: stored?.baseUrl ?? null, model: stored?.model ?? null, updatedAt: stored?.updatedAt ?? null };
  }

  async saveSettings(organizationId: string, input: { baseUrl: string; model: string; apiKey?: string }, userId: string): Promise<LlmSettingsView> {
    const stored = await this.settings.get(organizationId);
    let apiKeySealed: string;
    if (input.apiKey) apiKeySealed = this.secrets.seal(input.apiKey, keyContext(organizationId));
    // la clave guardada no se reutiliza contra otra dirección: se la estaría entregando a quien esté allí
    else if (stored && stored.baseUrl === input.baseUrl) apiKeySealed = stored.apiKeySealed;
    else throw new ValidationError("The API key is required", { apiKey: "required when the URL is new or changes" });
    await this.settings.save(organizationId, { baseUrl: input.baseUrl, model: input.model, apiKeySealed }, userId);
    return this.getSettings(organizationId);
  }

  async deleteSettings(organizationId: string): Promise<boolean> {
    return this.settings.delete(organizationId);
  }

  async generate(
    organizationId: string,
    datasetId: string,
    request: { itemIds: string[]; count: number; instruction: string | null },
  ): Promise<{ model: string; drafts: SeedExample[]; seedItemIds: string[] }> {
    const stored = await this.settings.get(organizationId);
    if (!stored) throw new LlmNotConfiguredError();
    const seeds = await this.seeds(datasetId, request.itemIds);
    const examples = seeds.map((s) => ({ input: s.input, expectedOutput: s.expectedOutput }));
    if (JSON.stringify(examples).length > MAX_SEED_CHARS) throw new ValidationError("The selected items are too long: select fewer", { itemIds: "too long" });

    const text = await this.llm.complete({
      baseUrl: stored.baseUrl,
      apiKey: this.secrets.open(stored.apiKeySealed, keyContext(organizationId)),
      model: stored.model,
      messages: buildGenerationMessages(examples, request.count, request.instruction),
    });
    const drafts = parseGeneratedItems(text, request.count);
    if (!drafts) throw new LlmUpstreamError("The AI model did not return examples in the expected format: try again");
    return { model: stored.model, drafts, seedItemIds: seeds.map((s) => s.originItemId) };
  }

  async accept(
    organizationId: string,
    datasetId: string,
    userId: string,
    request: { items: SeedExample[]; seedItemIds: string[] },
  ): Promise<{ added: DatasetItem[]; version: DatasetVersion | null }> {
    const stored = await this.settings.get(organizationId);
    if (!stored) throw new LlmNotConfiguredError();
    const generatedFrom: GeneratedFrom = { model: stored.model, generatedBy: userId, generatedAt: this.now().toISOString(), seedItemIds: request.seedItemIds };
    const added = await this.identity.addDatasetItems(
      datasetId,
      userId,
      request.items.map((i) => ({ input: i.input, expectedOutput: i.expectedOutput ?? null, metadata: { generatedFrom } })),
    );
    return { added, version: await this.identity.getLatestDatasetVersion(datasetId) };
  }

  /** Items de la última versión del dataset; cualquier id ajeno a ella se rechaza. */
  private async seeds(datasetId: string, itemIds: string[]): Promise<DatasetItem[]> {
    const version = await this.identity.getLatestDatasetVersion(datasetId);
    const wanted = new Set(itemIds);
    const found = version ? (await this.identity.listDatasetItems(version.id)).filter((i) => wanted.has(i.id)) : [];
    if (found.length !== wanted.size) throw new ValidationError("Some selected items are not in the latest version: reload the dataset", { itemIds: "not found" });
    return found;
  }
}
