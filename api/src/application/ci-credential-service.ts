import { randomBytes, timingSafeEqual } from "node:crypto";
import type { AssistantRegistryService } from "@/application/assistant-registry-service";
import type { CiCredentialRepository } from "@/application/ports/ci-credential-repository";
import type { SecretBox } from "@/application/ports/secret-box";
import { AssistantInvariantError, CiUnavailableError, ValidationError } from "@/domain/errors";

export interface CiCredentialStatus {
  configured: boolean;
  updatedAt: string | null;
  /** false = el agente cambió de repositorio después de guardar el token */
  matchesRepo: boolean;
  webhookPath: string;
}

const tokenContext = (experimentId: string): string => `ci-token:${experimentId}`;
const webhookContext = (experimentId: string): string => `ci-webhook:${experimentId}`;

/**
 * Token de GitLab de un agente (ADR-064): se guarda cifrado y ninguna respuesta lo devuelve. El secreto del webhook lo
 * genera MemTrace y solo se muestra al guardar.
 */
export class CiCredentialService {
  constructor(
    private readonly registry: Pick<AssistantRegistryService, "getCard">,
    private readonly credentials: CiCredentialRepository,
    private readonly box: SecretBox,
  ) {}

  async status(experimentId: string): Promise<CiCredentialStatus> {
    const [card, stored] = await Promise.all([this.registry.getCard(experimentId), this.credentials.get(experimentId)]);
    return {
      configured: stored !== null,
      updatedAt: stored?.updatedAt ?? null,
      matchesRepo: stored !== null && stored.repoUrl === card.repo?.url,
      webhookPath: `/api/v1/webhooks/gitlab/${experimentId}`,
    };
  }

  async save(experimentId: string, rawToken: string, userId: string): Promise<CiCredentialStatus & { webhookSecret: string }> {
    const token = rawToken.trim();
    if (!/^[\x21-\x7e]{8,255}$/.test(token)) throw new ValidationError("Invalid token", { token: "Paste the access token, without spaces" });
    const card = await this.registry.getCard(experimentId);
    if (card.repo?.provider !== "gitlab") throw new AssistantInvariantError("Access tokens are only used with GitLab: save the GitLab repository of the agent first.");
    const webhookSecret = randomBytes(32).toString("hex");
    await this.credentials.save(experimentId, {
      repoUrl: card.repo.url,
      tokenSealed: this.box.seal(token, tokenContext(experimentId)),
      webhookSecretSealed: this.box.seal(webhookSecret, webhookContext(experimentId)),
      updatedBy: userId,
    });
    return { ...(await this.status(experimentId)), webhookSecret };
  }

  async remove(experimentId: string): Promise<boolean> {
    return this.credentials.delete(experimentId);
  }

  /** El token en claro, solo para llamar al proveedor y solo contra el repositorio con el que se guardó. */
  async token(experimentId: string, repoUrl: string): Promise<string> {
    const stored = await this.credentials.get(experimentId);
    if (!stored) throw new CiUnavailableError("The agent has no GitLab access token: add it by editing the agent");
    if (stored.repoUrl !== repoUrl) throw new CiUnavailableError("The repository changed after the GitLab token was saved: save the token again");
    return this.box.open(stored.tokenSealed, tokenContext(experimentId));
  }

  /** ¿Lleva el webhook el secreto de este agente? Sin credencial o sin clave, no. */
  async verifyWebhook(experimentId: string, given: string | null): Promise<boolean> {
    if (!given || !this.box.available) return false;
    const stored = await this.credentials.get(experimentId);
    if (!stored) return false;
    let expected: Buffer;
    try {
      expected = Buffer.from(this.box.open(stored.webhookSecretSealed, webhookContext(experimentId)));
    } catch {
      return false;
    }
    const actual = Buffer.from(given);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
}
