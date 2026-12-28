import { METRIC_LABEL } from "@/domain/alert";
import type { AlertEmail, BudgetEmail, DriftEmail, IncidentEmail, ScopeFindingEmail } from "@/application/ports/email-sender";

/** Escapa lo que una persona escribió (nombre de regla, de experimento) antes de ponerlo en HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Sin saltos de línea ni caracteres de control: un asunto no puede abrir otra cabecera. */
function oneLine(text: string, max = 120): string {
  return text.replace(new RegExp("[\\u0000-\\u001f\\u007f\\u2028\\u2029]+", "g"), " ").trim().slice(0, max);
}

/** Solo enlaces http(s): el enlace sale de la configuración del servidor, pero el HTML no debe poder abrir `javascript:`. */
function safeLink(link: string): string {
  return /^https?:\/\//i.test(link) ? link : "#";
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const COMPARATOR_TEXT = { above: "above", below: "below" } as const;

const WRAP = (body: string) =>
  `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;color:#1c1f23;max-width:560px">${body}<p style="margin-top:24px;color:#6b7280;font-size:12px">This is an automatic message from MemTrace. It contains no conversation content.</p></div>`;

export function alertEmailContent(p: AlertEmail): { subject: string; html: string; text: string } {
  const headline = p.kind === "resolved" ? "is back to normal" : p.kind === "reminder" ? "is still firing" : "fired";
  const subject = `[MemTrace] ${p.kind === "resolved" ? "Resolved" : p.kind === "reminder" ? "Still firing" : "Alert"}: ${oneLine(p.ruleName)} · ${oneLine(p.experimentName)}`;
  const rule = p.ruleText ?? `${METRIC_LABEL[p.metric]} ${COMPARATOR_TEXT[p.comparator]} ${p.thresholdText} (last ${p.windowMinutes} min)`;
  const html = WRAP(
    `<p>The alert <strong>${escapeHtml(p.ruleName)}</strong> on <strong>${escapeHtml(p.experimentName)}</strong> ${headline}.</p>
<table style="border-collapse:collapse;font-size:14px">
<tr><td style="padding:4px 12px 4px 0;color:#6b7280">Rule</td><td>${escapeHtml(rule)}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#6b7280">Now</td><td><strong>${escapeHtml(p.valueText)}</strong></td></tr>
</table>
<p style="margin-top:16px"><a href="${escapeHtml(safeLink(p.link))}">Open the alerts of ${escapeHtml(p.experimentName)} in MemTrace</a></p>`,
  );
  const text = `The alert "${p.ruleName}" on ${p.experimentName} ${headline}.\nRule: ${rule}\nNow: ${p.valueText}\n${safeLink(p.link)}`;
  return { subject, html, text };
}

export function budgetEmailContent(p: BudgetEmail): { subject: string; html: string; text: string } {
  const title =
    p.level === "exceeded" ? "has exceeded its monthly cost budget" : p.level === "warning" ? "is close to its monthly cost budget" : "is on track to exceed its monthly cost budget";
  const subject = `[MemTrace] Cost budget ${p.level === "exceeded" ? "exceeded" : p.level === "warning" ? "warning" : "forecast"}: ${oneLine(p.experimentName)}`;
  const projected = p.projectedUsd === null ? "" : `<tr><td style="padding:4px 12px 4px 0;color:#6b7280">Forecast for the month</td><td>${escapeHtml(usd(p.projectedUsd))}</td></tr>`;
  const html = WRAP(
    `<p><strong>${escapeHtml(p.experimentName)}</strong> ${title}.</p>
<table style="border-collapse:collapse;font-size:14px">
<tr><td style="padding:4px 12px 4px 0;color:#6b7280">Spent this month</td><td><strong>${escapeHtml(usd(p.spentUsd))}</strong> (${Math.round(p.percent)} %)</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#6b7280">Budget</td><td>${escapeHtml(usd(p.budgetUsd))}</td></tr>
${projected}
</table>
<p style="margin-top:12px;color:#6b7280;font-size:12px">The cost is an estimate from the price catalog; models without a price count as zero.</p>
<p style="margin-top:16px"><a href="${escapeHtml(safeLink(p.link))}">Open the alerts of ${escapeHtml(p.experimentName)} in MemTrace</a></p>`,
  );
  const text = `${p.experimentName} ${title}.\nSpent this month: ${usd(p.spentUsd)} (${Math.round(p.percent)} %) of ${usd(p.budgetUsd)}${p.projectedUsd === null ? "" : `\nForecast for the month: ${usd(p.projectedUsd)}`}\n${safeLink(p.link)}`;
  return { subject, html, text };
}

const CONNECTION_LABEL = { mcp_server: "MCP server", tool: "Tool", agent: "Agent" } as const;

export function driftEmailContent(p: DriftEmail): { subject: string; html: string; text: string } {
  const what = p.connections.length === 1 ? "a connection nobody approved" : `${p.connections.length} connections nobody approved`;
  const subject = `[MemTrace] ${oneLine(p.experimentName)} uses ${what}`;
  const rows = p.connections
    .map((c) => {
      const trace = c.traceLink ? `<a href="${escapeHtml(safeLink(c.traceLink))}">Open trace</a>` : "";
      return `<tr><td style="padding:4px 12px 4px 0;color:#6b7280">${CONNECTION_LABEL[c.kind]}</td><td style="padding:4px 12px 4px 0"><strong>${escapeHtml(oneLine(c.name))}</strong></td><td>${trace}</td></tr>`;
    })
    .join("");
  const html = WRAP(
    `<p><strong>${escapeHtml(p.experimentName)}</strong> uses ${what}.</p>
<table style="border-collapse:collapse;font-size:14px">${rows}</table>
<p style="margin-top:12px;color:#6b7280;font-size:12px">MemTrace only detects these calls, it does not stop them.</p>
<p style="margin-top:16px"><a href="${escapeHtml(safeLink(p.link))}">Review the connections of ${escapeHtml(p.experimentName)} in MemTrace</a></p>`,
  );
  const list = p.connections.map((c) => `- ${CONNECTION_LABEL[c.kind]}: ${oneLine(c.name)}${c.traceLink ? ` (${safeLink(c.traceLink)})` : ""}`).join("\n");
  const text = `${p.experimentName} uses ${what}.\n${list}\nMemTrace only detects these calls, it does not stop them.\n${safeLink(p.link)}`;
  return { subject, html, text };
}

export function scopeFindingEmailContent(p: ScopeFindingEmail): { subject: string; html: string; text: string } {
  const what = p.findings.length === 1 ? "a difference from what was approved" : `${p.findings.length} differences from what was approved`;
  const subject = `[MemTrace] ${oneLine(p.experimentName)} has ${what}`;
  const line = (f: ScopeFindingEmail["findings"][number]) =>
    `${f.environment} · ${oneLine(f.subject)}: approved ${oneLine(f.approved ?? "nothing")}, observed ${oneLine(f.observed)} (signed by ${oneLine(f.approvedBy)} on ${f.approvedAt.slice(0, 10)})`;
  const items = p.findings
    .map((f) => `<li>${escapeHtml(line(f))}${f.traceLink ? ` <a href="${escapeHtml(safeLink(f.traceLink))}">Open trace</a>` : ""}</li>`)
    .join("");
  const html = WRAP(
    `<p><strong>${escapeHtml(p.experimentName)}</strong> has ${what}.</p>
<ul style="font-size:14px">${items}</ul>
<p style="margin-top:12px;color:#6b7280;font-size:12px">MemTrace only detects these differences, it does not stop them.</p>
<p style="margin-top:16px"><a href="${escapeHtml(safeLink(p.link))}">Open ${escapeHtml(p.experimentName)} in MemTrace</a></p>`,
  );
  const list = p.findings.map((f) => `- ${line(f)}${f.traceLink ? ` (${safeLink(f.traceLink)})` : ""}`).join("\n");
  const text = `${p.experimentName} has ${what}.\n${list}\n${safeLink(p.link)}`;
  return { subject, html, text };
}

export function incidentEmailContent(p: IncidentEmail): { subject: string; html: string; text: string } {
  const left = p.daysLeft <= 0 ? "the deadline to notify has passed" : `${p.daysLeft} ${p.daysLeft === 1 ? "day" : "days"} left to notify`;
  const lead = p.notice === "assigned" ? "A serious incident needs an owner's attention" : p.notice === "halfway" ? "Half of the time to notify has passed" : "The notification is due tomorrow or earlier";
  const subject = `[MemTrace] Incident: ${oneLine(p.title)} · ${left}`;
  const due = p.dueAt.slice(0, 10);
  const html = WRAP(
    `<p>${escapeHtml(lead)}: <strong>${escapeHtml(p.title)}</strong> on <strong>${escapeHtml(p.experimentName)}</strong>.</p>
<p><strong>${escapeHtml(left)}</strong> (due ${escapeHtml(due)}).</p>
<p style="margin-top:12px;color:#6b7280;font-size:12px">MemTrace does not send anything to the authority.</p>
<p style="margin-top:16px"><a href="${escapeHtml(safeLink(p.link))}">Open the incident in MemTrace</a></p>`,
  );
  const text = `${lead}: ${p.title} on ${p.experimentName}.\n${left} (due ${due}).\n${safeLink(p.link)}`;
  return { subject, html, text };
}
