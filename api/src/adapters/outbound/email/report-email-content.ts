/** HTML y texto plano del email de un informe. Todo lo escrito por una persona (o venido de las trazas) se escapa. */
import { formatValue, pointLabel, singleValue, type StepNames } from "@/domain/chart-presentation";
import { parseMarkdown, type Inline } from "@/domain/markdown";
import { emailRows, isKpi, type EmailBlock, type EmailChart, type ReportEmail } from "@/domain/report-email";
import { renderChartPng, seriesColor } from "./report-chart-image";

const WIDTH = 680;
// lo que queda para un bloque tras los márgenes de la página y de la hoja
const CONTENT = WIDTH - 72;
const GAP = 12;
const BRAND = "#00796f";
const LINE = "#d9e6e4";
const MUTED = "#4d6a67";

export interface InlineImage {
  cid: string;
  content: Buffer;
}

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const inline = (parts: Inline[]) =>
  parts
    .map((p) => {
      if (p.type === "bold") return `<strong>${escape(p.text)}</strong>`;
      if (p.type === "italic") return `<em>${escape(p.text)}</em>`;
      if (p.type === "link") return `<a href="${escape(p.href)}">${escape(p.text)}</a>`;
      return escape(p.text);
    })
    .join("");

function markdownHtml(source: string): string {
  return parseMarkdown(source)
    .map((b) => {
      if (b.type === "heading") return `<p style="margin:0 0 8px;font-weight:bold;font-size:${17 - b.level}px">${inline(b.content)}</p>`;
      if (b.type === "paragraph") return `<p style="margin:0 0 8px">${inline(b.content)}</p>`;
      const tag = b.ordered ? "ol" : "ul";
      return `<${tag} style="margin:0 0 8px;padding-left:20px">${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${tag}>`;
    })
    .join("");
}

const card = (body: string, title?: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:8px;border-collapse:separate;background:#ffffff">${
    title ? `<tr><td style="padding:7px 10px;border-bottom:1px solid #e6efee;font-size:12px;font-weight:bold">${escape(title)}</td></tr>` : ""
  }<tr><td style="padding:8px 10px;font-size:12.5px;line-height:1.5">${body}</td></tr></table>`;

const bigNumber = (label: string, value: string) => card(`<div style="font-size:11px;font-weight:bold;color:${MUTED}">${escape(label)}</div><div style="font-size:22px;font-weight:bold">${escape(value)}</div>`);

const note = (message: string, title: string) => card(`<span style="color:${MUTED}">${message}</span>`, title);

/** Barras horizontales en HTML: el nombre y la cifra se leen enteros en cualquier cliente de correo. Una tarta enseña su reparto. */
function barsHtml(chart: EmailChart, points: ReadonlyArray<{ label: string; value: number }>, names: StepNames): string {
  const pie = chart.chartType === "pie";
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const max = Math.max(...points.map((p) => p.value));
  const share = (v: number) => {
    const percent = total ? (v / total) * 100 : 0;
    return percent > 0 && percent < 0.5 ? "<1 %" : `${Math.round(percent)} %`;
  };
  const rows = [...points]
    .map((p, i) => ({ ...p, color: seriesColor(i) }))
    .sort((a, b) => b.value - a.value)
    .map((p) => {
      const width = p.value > 0 ? Math.max(1, Math.round((p.value / max) * 100)) : 0;
      const bar = width ? `<table role="presentation" width="${width}%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${p.color}" style="height:14px;line-height:14px;font-size:1px;border-radius:0 4px 4px 0">&nbsp;</td></tr></table>` : "";
      return `<tr><td width="180" style="padding:5px 10px 5px 0;word-break:break-word">${escape(pointLabel(p.label, chart.groupByAttribute, names))}</td><td style="padding:5px 0">${bar}</td><td width="80" align="right" style="padding:5px 0 5px 10px;font-weight:bold;white-space:nowrap">${escape(pie ? share(p.value) : formatValue(chart.metric, p.value))}</td></tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px">${rows}</table>`;
}

function blockHtml(block: EmailBlock, names: StepNames, images: InlineImage[]): string {
  if (block.type === "text") return card(markdownHtml(block.markdown));
  const { chart } = block;
  if (!chart.result) return note("No se ha podido calcular este gráfico.", chart.name);
  const { points, timeseries } = chart.result;
  if (isKpi(block)) return bigNumber(chart.name, formatValue(chart.metric, singleValue(chart.metric, points)));
  const overTime = chart.chartType === "line" || chart.chartType === "area";
  if (!(overTime ? timeseries : points).length) return note("Sin datos en este periodo.", chart.name);
  if (chart.chartType === "table") {
    const cell = `padding:4px 6px;border-bottom:1px solid #e6efee`;
    const rows = points.map((p) => `<tr><td style="${cell}">${escape(pointLabel(p.label, chart.groupByAttribute, names))}</td><td style="${cell};text-align:right">${escape(formatValue(chart.metric, p.value))}</td></tr>`).join("");
    return card(`<table width="100%" cellpadding="0" cellspacing="0" style="font-size:12px">${rows}</table>`, chart.name);
  }
  if (!overTime) return card(barsHtml(chart, points, names), chart.name);
  // 2 px de borde y 20 de relleno de la tarjeta
  const inner = CONTENT - 22;
  const cid = `chart-${images.length + 1}`;
  images.push({ cid, content: renderChartPng({ ...chart, result: chart.result }, names, inner, 240) });
  return card(`<img src="cid:${cid}" width="${inner}" alt="${escape(chart.name)}" style="display:block;width:100%;height:auto">`, chart.name);
}

const spacer = `<div style="height:${GAP}px;line-height:${GAP}px">&nbsp;</div>`;

function rowHtml(row: EmailBlock[], names: StepNames, images: InlineImage[]): string {
  if (row.length === 1) return blockHtml(row[0]!, names, images);
  const cells = row.map((block, i) => {
    const padding = `padding-left:${i ? GAP / 2 : 0}px;padding-right:${i < row.length - 1 ? GAP / 2 : 0}px`;
    return `<td width="${Math.floor(100 / row.length)}%" valign="top" style="${padding}">${blockHtml(block, names, images)}</td>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>${cells.join("")}</tr></table>`;
}

const same = (a: string, b: string) => a.trim().toLocaleLowerCase("es") === b.trim().toLocaleLowerCase("es");

/** Las pestañas y secciones sin bloques no salen, y una sección que repite el título de su pestaña no lo repite. */
function tabsHtml(email: ReportEmail, names: StepNames, images: InlineImage[]): string {
  // el número de una pestaña sin nombre es el que tiene en pantalla, aunque otras no salgan
  const tabs = email.tabs
    .map((tab, i) => ({ title: tab.title || `Pestaña ${i + 1}`, named: Boolean(tab.title), sections: tab.sections.filter((s) => s.blocks.length) }))
    .filter((tab) => tab.sections.length);
  return tabs
    .map((tab) => {
      // como en pantalla: una sola pestaña sin nombre no lleva título
      const title = email.tabs.length > 1 || tab.named ? `<h2 style="margin:24px 0 12px;font-size:16px;color:${BRAND}">${escape(tab.title)}</h2>` : "";
      const sections = tab.sections
        .map((section) => {
          const heading = section.title && !(title && same(section.title, tab.title)) ? `<h3 style="margin:14px 0 8px;font-size:14px">${escape(section.title)}</h3>` : "";
          return heading + emailRows(section.blocks).map((row) => rowHtml(row, names, images)).join(spacer) + spacer;
        })
        .join("");
      return title + sections;
    })
    .join("");
}

const day = (d: Date) => d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function reportEmailContent(email: ReportEmail, names: StepNames): { subject: string; html: string; text: string; images: InlineImage[] } {
  const images: InlineImage[] = [];
  const period = `${day(email.from)} – ${day(email.to)}`;
  const tabs = tabsHtml(email, names, images);
  const button = `<a href="${escape(email.appUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;padding:11px 16px;border-radius:8px;white-space:nowrap">Ver informe en vivo</a>`;

  const html = `<div style="background:#f2f6f5;padding:20px 12px;font-family:'Plus Jakarta Sans',Helvetica,Arial,sans-serif;color:#0a2321">
<div style="max-width:${CONTENT}px;margin:0 auto;background:#ffffff;border-radius:14px;padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="middle"><div style="font-size:12px;font-weight:bold;color:${BRAND}">MemTrace</div><h1 style="margin:4px 0;font-size:22px">${escape(email.reportName)}</h1><div style="font-size:12px;color:${MUTED}">${escape(email.experimentName)} · ${period}</div></td>
<td valign="middle" align="right" style="padding-left:12px">${button}</td>
</tr></table>
${tabs}
</div>
</div>`;

  return {
    subject: `Informe "${email.reportName}" — ${email.experimentName} (MemTrace)`,
    html,
    text: `Informe "${email.reportName}" de ${email.experimentName} (${period}).\nÁbrelo en ${email.appUrl}`,
    images,
  };
}
