import type { StepNames } from "@/domain/chart-presentation";
import type { ReportEmail } from "@/domain/report-email";
import type { ConnectionKind } from "@/domain/assistant-registry";
import type { AlertEventKind, AlertMetric, BudgetLevel, Comparator } from "@/domain/alert";

/** Puerto de salida: envío de emails (ADR-014). */
export interface EmailSender {
  sendInvitationEmail(params: { to: string; invitedByName: string; targetName: string; roleLabel: string; appUrl: string }): Promise<void>;
  /** Un informe con su diseño (ADR-107): las imágenes de los gráficos viajan dentro del email. */
  sendReportSnapshotEmail(params: { to: string[]; report: ReportEmail; stepNames: StepNames }): Promise<void>;
  /**
   * Aviso de una alerta (ADR-086). Un email por destinatario: nadie ve las direcciones de los demás. Sin contenido de trazas.
   * Devuelve a cuántas direcciones se envió de verdad (0 sin proveedor de correo): el evaluador lo guarda en el historial.
   */
  sendAlertEmail(params: AlertEmail): Promise<number>;
  /** Aviso de un presupuesto de coste (ADR-086), también un email por destinatario. */
  sendBudgetEmail(params: BudgetEmail): Promise<number>;
  /** Conexiones que un agente usa y nadie ha aprobado (ADR-053), un email por destinatario. */
  sendDriftEmail(params: DriftEmail): Promise<number>;
  /** Plazo de notificación de un incidente grave (AI Act, art. 73), un email por destinatario. */
  sendIncidentEmail(params: IncidentEmail): Promise<number>;
  /** Diferencias entre lo aprobado y lo desplegado (ADR-113), un email por destinatario. */
  sendScopeFindingEmail(params: ScopeFindingEmail): Promise<number>;
}

export interface ScopeFindingEmail {
  to: string[];
  experimentName: string;
  /** los nombres salen de las trazas: se escapan antes de ponerlos en HTML */
  findings: Array<{ environment: string; subject: string; approved: string | null; observed: string; approvedBy: string; approvedAt: string; traceLink: string | null }>;
  link: string;
}

export interface IncidentEmail {
  to: string[];
  notice: "assigned" | "halfway" | "day_before";
  title: string;
  experimentName: string;
  daysLeft: number;
  /** ISO */
  dueAt: string;
  link: string;
}

export interface DriftEmail {
  to: string[];
  experimentName: string;
  /** los nombres salen de las trazas: se escapan antes de ponerlos en HTML */
  connections: Array<{ kind: ConnectionKind; name: string; traceLink: string | null }>;
  /** la ficha del agente, donde se aprueban o bloquean */
  link: string;
}

export interface AlertEmail {
  to: string[];
  kind: AlertEventKind;
  ruleName: string;
  experimentName: string;
  metric: AlertMetric;
  comparator: Comparator;
  windowMinutes: number;
  /** la regla en una frase (`describeAlertRule`); si falta, se arma con la métrica y la ventana */
  ruleText?: string;
  /** ya con su unidad: «12.5 %», «$3.20» */
  valueText: string;
  thresholdText: string;
  /** enlace a la pantalla de alertas del experimento */
  link: string;
}

export interface BudgetEmail {
  to: string[];
  level: BudgetLevel;
  experimentName: string;
  budgetUsd: number;
  spentUsd: number;
  percent: number;
  projectedUsd: number | null;
  link: string;
}
