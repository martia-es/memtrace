import type { AssistantRegistryRepository } from "@/application/ports/assistant-registry-repository";
import type { EmailSender } from "@/application/ports/email-sender";
import { DAILY_EMAIL_CAP_PER_ORGANIZATION } from "@/domain/alert";

export interface DriftNotifierSummary {
  experiments: number;
  emailed: number;
  failed: number;
}

/**
 * Cuenta por correo las conexiones usadas y sin aprobar (ADR-053), una vez cada una y con un solo correo por agente y pasada.
 * Sin destinatarios, sin proveedor de correo o con el tope del día agotado no se marca nada: se reintenta en la pasada siguiente.
 */
export class DriftNotifier {
  constructor(
    private readonly repo: Pick<AssistantRegistryRepository, "listDriftToEmail" | "markDriftEmailed">,
    private readonly cap: { emailsSentSince(organizationId: string, since: Date): Promise<number> },
    private readonly email: EmailSender,
    private readonly appUrl: string,
    private readonly now: () => Date = () => new Date(),
    private readonly dailyCap: number = DAILY_EMAIL_CAP_PER_ORGANIZATION,
  ) {}

  async run(): Promise<DriftNotifierSummary> {
    const now = this.now();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const base = this.appUrl.replace(/\/+$/, "");
    const summary: DriftNotifierSummary = { experiments: 0, emailed: 0, failed: 0 };
    for (const item of await this.repo.listDriftToEmail()) {
      try {
        const left = this.dailyCap - (await this.cap.emailsSentSince(item.organizationId, today));
        const to = item.recipients.slice(0, Math.max(0, left));
        if (to.length === 0) continue;
        const experiment = `${base}/e/${encodeURIComponent(item.experimentId)}`;
        const sent = await this.email.sendDriftEmail({
          to,
          experimentName: item.experimentName,
          connections: item.connections.map((c) => ({ kind: c.kind, name: c.name, traceLink: c.evidenceTraceId ? `${experiment}/traces/${encodeURIComponent(c.evidenceTraceId)}` : null })),
          link: `${base}/assistants/${encodeURIComponent(item.experimentId)}?tab=connections`,
        });
        if (sent === 0) continue;
        await this.repo.markDriftEmailed(item.experimentId, item.connections.map((c) => c.id), sent, now);
        summary.experiments += 1;
        summary.emailed += sent;
      } catch (error) {
        summary.failed += 1;
        console.error(`[drift] could not email experiment ${item.experimentId}:`, error);
      }
    }
    return summary;
  }
}
