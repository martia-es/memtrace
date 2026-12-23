/** Credenciales de CI de cada agente, ya cifradas (ADR-064). PostgreSQL. */
export interface SealedCiCredential {
  repoUrl: string;
  tokenSealed: string;
  webhookSecretSealed: string;
  updatedAt: string;
}

export interface CiCredentialRepository {
  get(experimentId: string): Promise<SealedCiCredential | null>;
  save(experimentId: string, input: Omit<SealedCiCredential, "updatedAt"> & { updatedBy: string }): Promise<SealedCiCredential>;
  /** false si no había ninguna */
  delete(experimentId: string): Promise<boolean>;
}
