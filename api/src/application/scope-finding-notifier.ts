import type { ApprovedScopeRepository } from "@/application/ports/approved-scope-repository";
import type { EmailSender } from "@/application/ports/email-sender";
import { DAILY_EMAIL_CAP_PER_ORGANIZATION } from "@/domain/alert";

/**
 * Avisa por correo de cada hallazgo (ADR-113) una sola vez, con un correo por agente y pasada, a los destinatarios de avisos de
 * conexiones. Sin destinatarios, sin proveedor o con el tope del día agotado no se marca nada: se reintenta en la pasada siguiente.
 */
export class ScopeFindingNotifier {
  constructor(
    private readonly repo: Pick<ApprovedScopeRepository, "listFindingsToEmail" | "markEmailed">,
    private readonly cap: { emailsSentSince(organizationId: string, since: Date): Promise<number> },
    private readonly email: EmailSender,
    private readonly appUrl: string,
    private readonly now: () => Date = () => new Date(),
    private readonly dailyCap: number = DAILY_EMAIL_CAP_PER_ORGANIZATION,
  ) {}

  async run(): Promise<{ experiments: number; emailed: number; failed: number }> {
    const now = this.now();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const base = this.appUrl.replace(/\/+$/, "");
    const summary = { experiments: 0, emailed: 0, failed: 0 };
    for (const item of await this.repo.listFindingsToEmail()) {
      try {
        const left = this.dailyCap - (await this.cap.emailsSentSince(item.organizationId, today));
        const to = item.recipients.slice(0, Math.max(0, left));
        if (to.length === 0) continue;
        const sent = await this.email.sendScopeFindingEmail({
          to,
          experimentName: item.experimentName,
          findings: item.findings.map((f) => ({
            environment: f.environment,
            subject: f.subject,
            approved: f.approved,
            observed: f.observed,
            approvedBy: f.approvedBy.email,
            approvedAt: f.approvedAt,
            traceLink: f.traceId ? `${base}/e/${encodeURIComponent(item.experimentId)}/traces/${encodeURIComponent(f.traceId)}` : null,
          })),
          link: `${base}/assistants/${encodeURIComponent(item.experimentId)}`,
        });
        if (sent === 0) continue;
        await this.repo.markEmailed(item.experimentId, item.findings.map((f) => f.id), sent, now);
        summary.experiments += 1;
        summary.emailed += sent;
      } catch (error) {
        summary.failed += 1;
        console.error(`[scope-findings] could not email experiment ${item.experimentId}:`, error);
      }
    }
    return summary;
  }
}
