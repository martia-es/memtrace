export interface StoredLlmSettings {
  baseUrl: string;
  model: string;
  apiKeySealed: string;
  updatedAt: string;
}

export interface LlmSettingsRepository {
  get(organizationId: string): Promise<StoredLlmSettings | null>;
  save(organizationId: string, settings: { baseUrl: string; model: string; apiKeySealed: string }, userId: string): Promise<void>;
  delete(organizationId: string): Promise<boolean>;
}
