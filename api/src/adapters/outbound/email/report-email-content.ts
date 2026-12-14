/** HTML y texto plano del email de un informe. Todo lo escrito por una persona (o venido de las trazas) se escapa. */
import { formatValue, pointLabel, singleValue, type StepNames } from "@/domain/chart-presentation";
import { parseMarkdown, type Inline } from "@/domain/markdown";
import { gridTree, type EmailBlock, type GridNode, type ReportEmail } from "@/domain/report-email";
import { renderChartPng } from "./report-chart-image";

const WIDTH = 640;
const GAP = 8;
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

function blockHtml(block: EmailBlock, width: number, names: StepNames, images: InlineImage[]): string {
  if (block.type === "text") return card(markdownHtml(block.markdown));
  const { chart } = block;
  if (!chart.result) return card(`<span style="color:${MUTED}">No se ha podido calcular este gráfico.</span>`, chart.name);
  const { points, timeseries } = chart.result;
  if (block.type === "kpi" || chart.chartType === "number") return bigNumber(chart.name, formatValue(chart.metric, singleValue(chart.metric, points)));
  if (!points.length && !timeseries.length) return card(`<span style="color:${MUTED}">Sin datos en este periodo.</span>`, chart.name);
  if (chart.chartType === "table") {
    const cell = `padding:4px 6px;border-bottom:1px solid #e6efee`;
    const rows = points.map((p) => `<tr><td style="${cell}">${escape(pointLabel(p.label, chart.groupByAttribute, names))}</td><td style="${cell};text-align:right">${escape(formatValue(chart.metric, p.value))}</td></tr>`).join("");
    return card(`<table width="100%" cellpadding="0" cellspacing="0" style="font-size:12px">${rows}</table>`, chart.name);
  }
  // 2 px de borde y 20 de relleno de la tarjeta
  const inner = Math.max(120, width - 22);
  const height = Math.min(320, Math.max(160, block.h * 45));
  const cid = `chart-${images.length + 1}`;
  images.push({ cid, content: renderChartPng({ ...chart, result: chart.result }, names, inner, height) });
  return card(`<img src="cid:${cid}" width="${inner}" alt="${escape(chart.name)}" style="display:block;width:100%;height:auto">`, chart.name);
}

function nodeHtml(node: GridNode<EmailBlock>, width: number, span: number, names: StepNames, images: InlineImage[]): string {
  if (node.kind === "block") return blockHtml(node.block, width, names, images);
  if (node.kind === "stack") return node.children.map((c) => nodeHtml(c, width, span, names, images)).join(`<div style="height:${GAP}px;line-height:${GAP}px">&nbsp;</div>`);
  const cells = node.columns.map((column, i) => {
    const columnWidth = Math.floor((width * column.w) / span);
    const padding = `padding-left:${i ? GAP / 2 : 0}px;padding-right:${i < node.columns.length - 1 ? GAP / 2 : 0}px`;
    const body = column.node ? nodeHtml(column.node, columnWidth - GAP, column.w, names, images) : "&nbsp;";
    return `<td width="${columnWidth}" valign="top" style="${padding}">${body}</td>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>${cells.join("")}</tr></table>`;
}

const day = (d: Date) => d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function reportEmailContent(email: ReportEmail, names: StepNames): { subject: string; html: string; text: string; images: InlineImage[] } {
  const images: InlineImage[] = [];
  const period = `${day(email.from)} – ${day(email.to)}`;
  const tabs = email.tabs
    .map((tab, i) => {
      // como en pantalla: una sola pestaña sin nombre no lleva título
      const title = email.tabs.length > 1 || tab.title ? `<h2 style="margin:22px 0 8px;font-size:15px;color:#00796f">${escape(tab.title || `Pestaña ${i + 1}`)}</h2>` : "";
      const sections = tab.sections
        .map((section) => {
          const heading = section.title ? `<h3 style="margin:14px 0 8px;font-size:14px">${escape(section.title)}</h3>` : "";
          const body = section.blocks.length ? nodeHtml(gridTree(section.blocks), WIDTH, 12, names, images) : "";
          return `${heading}${body}<div style="height:${GAP}px;line-height:${GAP}px">&nbsp;</div>`;
        })
        .join("");
      return title + sections;
    })
    .join("");

  const html = `<div style="max-width:${WIDTH}px;margin:0 auto;font-family:'Plus Jakarta Sans',Helvetica,Arial,sans-serif;color:#0a2321">
<h1 style="margin:0 0 4px;font-size:20px">${escape(email.reportName)}</h1>
<p style="margin:0 0 12px;font-size:12px;color:${MUTED}">${escape(email.experimentName)} · ${period}</p>
${tabs}
<p style="margin-top:20px;font-size:13px"><a href="${escape(email.appUrl)}">Ver el informe en vivo en MemTrace</a></p>
</div>`;

  return {
    subject: `Informe "${email.reportName}" — ${email.experimentName} (MemTrace)`,
    html,
    text: `Informe "${email.reportName}" de ${email.experimentName} (${period}).\nÁbrelo en ${email.appUrl}`,
    images,
  };
}
