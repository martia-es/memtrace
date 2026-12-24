import type { EmailSender } from "@/application/ports/email-sender";
import type { IncidentRepository } from "@/application/ports/incident-repository";
import { daysLeft, dueAt, noticesDue } from "@/domain/incident";

/**
 * Avisos de plazo de los incidentes (ADR-112): al responsable y a la lista extra de la organización, al asignar, a mitad de
 * plazo y la víspera. Lo ejecuta el CronJob de alertas. Cada aviso se marca una vez enviado y no se repite.
 */
export class IncidentNotifier {
  constructor(
    private readonly repo: IncidentRepository,
    private readonly email: EmailSender,
    private readonly appUrl: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(): Promise<{ notices: number; failed: number }> {
    let notices = 0;
    let failed = 0;
    const now = this.now();
    for (const { incident, ownerEmail, recipients, sent } of await this.repo.listPending()) {
      for (const notice of noticesDue(incident, new Set(sent), now)) {
        const to = [...new Set([...(ownerEmail ? [ownerEmail.toLowerCase()] : []), ...recipients])];
        if (to.length === 0) continue;
        try {
          const due = dueAt(incident);
          await this.email.sendIncidentEmail({
            to,
            notice: notice.kind === "halfway" || notice.kind === "day_before" ? notice.kind : "assigned",
            title: incident.title,
            experimentName: incident.experimentName,
            daysLeft: daysLeft(due, now),
            dueAt: due.toISOString(),
            link: `${this.appUrl.replace(/\/+$/, "")}/e/${encodeURIComponent(incident.experimentId)}/incidents?incident=${incident.id}`,
          });
          await this.repo.markNotices(incident.id, notice.marks);
          notices++;
        } catch (error) {
          console.error(`[incidents] notice ${notice.kind} of ${incident.id} failed:`, error);
          failed++;
        }
      }
    }
    return { notices, failed };
  }
}
