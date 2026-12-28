import { Resend } from "resend";
import type { AlertEmail, BudgetEmail, DriftEmail, EmailSender, IncidentEmail, ScopeFindingEmail } from "@/application/ports/email-sender";
import type { StepNames } from "@/domain/chart-presentation";
import type { ReportEmail } from "@/domain/report-email";
import { alertEmailContent, budgetEmailContent, driftEmailContent, incidentEmailContent, scopeFindingEmailContent } from "./alert-emails";

/** Se usa cuando no hay RESEND_API_KEY configurada (p.ej. entornos de dev): no debe romper el flujo de invitación. */
export class NoopEmailSender implements EmailSender {
  async sendInvitationEmail(params: { to: string }): Promise<void> {
    console.warn(`[email] RESEND_API_KEY no configurada: invitación a ${params.to} no enviada.`);
  }

  async sendReportSnapshotEmail(params: { to: string[] }): Promise<void> {
    console.warn(`[email] RESEND_API_KEY no configurada: informe no enviado a ${params.to.join(", ")}.`);
  }

  async sendAlertEmail(params: AlertEmail): Promise<number> {
    console.warn(`[email] RESEND_API_KEY no configurada: alerta "${params.ruleName}" no enviada a ${params.to.length} dirección(es).`);
    return 0;
  }

  async sendBudgetEmail(params: BudgetEmail): Promise<number> {
    console.warn(`[email] RESEND_API_KEY no configurada: aviso de presupuesto de ${params.experimentName} no enviado a ${params.to.length} dirección(es).`);
    return 0;
  }

  async sendDriftEmail(params: DriftEmail): Promise<number> {
    console.warn(`[email] RESEND_API_KEY no configurada: aviso de conexiones de ${params.experimentName} no enviado a ${params.to.length} dirección(es).`);
    return 0;
  }

  async sendScopeFindingEmail(params: ScopeFindingEmail): Promise<number> {
    console.warn(`[email] RESEND_API_KEY no configurada: hallazgos de ${params.experimentName} no enviados a ${params.to.length} dirección(es).`);
    return 0;
  }

  async sendIncidentEmail(params: IncidentEmail): Promise<number> {
    console.warn(`[email] RESEND_API_KEY no configurada: aviso del incidente "${params.title}" no enviado a ${params.to.length} dirección(es).`);
    return 0;
  }
}

export class ResendEmailSender implements EmailSender {
  private readonly resend: Resend;

  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    this.resend = new Resend(apiKey);
  }

  async sendInvitationEmail(params: { to: string; invitedByName: string; targetName: string; roleLabel: string; appUrl: string }): Promise<void> {
    await this.resend.emails.send({
      from: this.from,
      to: params.to,
      subject: `${params.invitedByName} te ha invitado a ${params.targetName} en MemTrace`,
      html: `<p>${params.invitedByName} te ha invitado como <strong>${params.roleLabel}</strong> a <strong>${params.targetName}</strong> en MemTrace.</p>
<p>Inicia sesión con tu cuenta de Google o Microsoft en <a href="${params.appUrl}">${params.appUrl}</a> para tener acceso automáticamente.</p>`,
    });
  }

  async sendReportSnapshotEmail(params: { to: string[]; report: ReportEmail; stepNames: StepNames }): Promise<void> {
    // carga diferida: los workers usan este adaptador para las alertas y su imagen no lleva el binario que dibuja gráficos
    const { reportEmailContent } = await import("./report-email-content");
    const { subject, html, text, images } = reportEmailContent(params.report, params.stepNames);
    const { error } = await this.resend.emails.send({
      from: this.from,
      to: params.to,
      subject,
      html,
      text,
      attachments: images.map((i) => ({ filename: `${i.cid}.png`, content: i.content, contentType: "image/png", inlineContentId: i.cid })),
    });
    // sin esto el dashboard diría «Enviado» aunque el proveedor lo haya rechazado
    if (error) throw new Error(`could not send the report email: ${error.message}`);
  }

  async sendAlertEmail(params: AlertEmail): Promise<number> {
    const { subject, html, text } = alertEmailContent(params);
    return this.sendEach(params.to, subject, html, text);
  }

  async sendBudgetEmail(params: BudgetEmail): Promise<number> {
    const { subject, html, text } = budgetEmailContent(params);
    return this.sendEach(params.to, subject, html, text);
  }

  async sendDriftEmail(params: DriftEmail): Promise<number> {
    const { subject, html, text } = driftEmailContent(params);
    return this.sendEach(params.to, subject, html, text);
  }

  async sendScopeFindingEmail(params: ScopeFindingEmail): Promise<number> {
    const { subject, html, text } = scopeFindingEmailContent(params);
    return this.sendEach(params.to, subject, html, text);
  }

  async sendIncidentEmail(params: IncidentEmail): Promise<number> {
    const { subject, html, text } = incidentEmailContent(params);
    return this.sendEach(params.to, subject, html, text);
  }

  /** Un email por destinatario (nadie ve a los demás); un fallo no impide el resto. Devuelve cuántos salieron. */
  private async sendEach(recipients: string[], subject: string, html: string, text: string): Promise<number> {
    const results = await Promise.allSettled(recipients.map((to) => this.resend.emails.send({ from: this.from, to, subject, html, text })));
    let sent = 0;
    for (const r of results) {
      if (r.status === "fulfilled" && !r.value.error) sent += 1;
      else console.error("[email] could not send an alert email:", r.status === "rejected" ? r.reason : r.value.error);
    }
    return sent;
  }
}
