import type { IncidentDto, IncidentStatusDto } from "@contract";
import { dateLocale, t, tp } from "./i18n";

export const INCIDENT_SEVERITIES = ["unassessed", "serious", "death", "widespread"] as const;
export const INCIDENT_STATUSES = ["open", "investigating", "notified", "closed", "dismissed"] as const;

export const severityLabel = (s: IncidentDto["severity"]): string => t(`incidents.severity.${s}`);
export const statusLabel = (s: IncidentStatusDto): string => t(`incidents.status.${s}`);
export const statusTone = (s: IncidentStatusDto) => ({ open: "error", investigating: "warn", notified: "ok", closed: "neutral", dismissed: "neutral" } as const)[s];
export const isPending = (i: Pick<IncidentDto, "status">): boolean => i.status === "open" || i.status === "investigating";
export const daysLeft = (i: Pick<IncidentDto, "dueAt">, now: number): number => Math.ceil((new Date(i.dueAt).getTime() - now) / 86_400_000);
export const shortDate = (iso: string): string => new Date(iso).toLocaleDateString(dateLocale("en-GB"), { day: "numeric", month: "short", year: "numeric" });

/** La columna «Notify in»: cuenta atrás mientras corre; la fecha de envío si ya se notificó. */
export function deadlineText(i: IncidentDto, now: number): string {
  if (isPending(i)) return daysLeft(i, now) <= 0 ? t("incidents.overdue") : tp("incidents.days", daysLeft(i, now));
  return i.notifiedAt ? t("incidents.sent_on", { date: shortDate(i.notifiedAt) }) : "—";
}
