import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reportEmailContent } from "@/adapters/outbound/email/report-email-content";
import { emailRows, type EmailBlock, type EmailChart, type ReportEmail } from "@/domain/report-email";

const position = (id: string, x: number, y: number, w: number, h: number) => ({ id, x, y, w, h });
const text = (id: string, x: number, y: number, w: number, h: number, markdown = id): EmailBlock => ({ ...position(id, x, y, w, h), type: "text", markdown });
const chart = (over: Partial<EmailChart>): EmailChart => ({ name: "Tool calls", chartType: "bar", metric: "count", groupByAttribute: "gen_ai.tool.name", result: { points: [{ label: "get_weather", value: 73 }, { label: "consultar_pedido", value: 17 }], timeseries: [] }, ...over });
const block = (id: string, x: number, y: number, w: number, h: number, type: "chart" | "kpi", c: EmailChart): EmailBlock => ({ ...position(id, x, y, w, h), type, chart: c });

const email = (blocks: EmailBlock[]): ReportEmail => ({
  reportName: "Tool usage <b>",
  experimentName: "weather",
  from: new Date("2026-09-15T00:00:00Z"),
  to: new Date("2026-12-14T00:00:00Z"),
  appUrl: "http://localhost:8080",
  tabs: [
    { title: "Overview", sections: [{ title: "Volume", blocks }] },
    { title: "Models", sections: [{ title: null, blocks: [text("n", 0, 0, 12, 2, "<img src=x> **bold** [x](javascript:1)")] }] },
  ],
});

describe("report email layout", () => {
  it("puts one block per row, in reading order, and lets consecutive KPIs share one", () => {
    const kpi = (id: string, x: number, y: number) => block(id, x, y, 2, 2, "kpi", chart({}));
    const rows = emailRows([text("t", 0, 4, 12, 2), kpi("b", 2, 0), kpi("a", 0, 0), block("c", 6, 2, 6, 2, "chart", chart({})), kpi("d", 4, 0), kpi("e", 6, 0), kpi("f", 8, 0)]);
    expect(rows.map((r) => r.map((b) => b.id))).toEqual([["a", "b", "d", "e"], ["f"], ["c"], ["t"]]);
  });
});

describe("report email content", () => {
  const series = chart({ name: "Calls", chartType: "line", groupByAttribute: null, result: { points: [], timeseries: [{ bucketStartMs: Date.UTC(2026, 9, 1), points: [{ label: "llm", value: 2 }] }, { bucketStartMs: Date.UTC(2026, 10, 1), points: [{ label: "llm", value: 9 }] }] } });
  const content = reportEmailContent(
    email([
      block("k", 0, 0, 3, 2, "kpi", chart({ name: "Model calls", result: { points: [{ label: "llm", value: 1284 }], timeseries: [] } })),
      block("p", 0, 2, 6, 4, "chart", chart({ chartType: "pie" })),
      block("b", 6, 2, 6, 4, "chart", chart({})),
      block("l", 0, 6, 12, 4, "chart", series),
      block("f", 0, 10, 12, 2, "chart", chart({ name: "Broken", result: null })),
    ]),
    { llm: "LLM calls" },
  );

  it("draws only charts over time as PNG and references them from the message", () => {
    expect(content.images).toHaveLength(1);
    for (const image of content.images) {
      expect(image.content.subarray(1, 4).toString()).toBe("PNG");
      expect(content.html).toContain(`cid:${image.cid}`);
    }
    if (process.env.EMAIL_PREVIEW) {
      const html = content.images.reduce((h, i) => h.replace(`cid:${i.cid}`, `data:image/png;base64,${i.content.toString("base64")}`), content.html);
      writeFileSync(process.env.EMAIL_PREVIEW, `<meta charset="utf-8">${html}`);
      content.images.forEach((i) => writeFileSync(`${process.env.EMAIL_PREVIEW}.${i.cid}.png`, i.content));
    }
  });

  it("writes figures and tabs as text, says when a chart failed and escapes what people wrote", () => {
    expect(content.html).toContain("1284");
    expect(content.html).toContain("Overview");
    expect(content.html).toContain("No se ha podido calcular este gráfico.");
    expect(content.html).toContain("Tool usage &lt;b&gt;");
    expect(content.html).toContain("&lt;img src=x&gt; <strong>bold</strong>");
    expect(content.html).not.toContain('href="javascript');
  });

  it("writes bars with full names, a pie as shares of the total", () => {
    expect(content.html).toContain("consultar_pedido");
    expect(content.html).toContain("81 %");
    expect(content.html).toContain(">73<");
  });

  it("leaves out empty tabs and a section title that repeats its tab", () => {
    const { html } = reportEmailContent(
      { ...email([]), tabs: [{ title: "Resumen", sections: [{ title: "resumen", blocks: [text("a", 0, 0, 12, 2)] }] }, { title: "Vacía", sections: [{ title: "Nada", blocks: [] }] }] },
      {},
    );
    expect(html.match(/resumen/gi)).toHaveLength(1);
    expect(html).not.toContain("Vacía");
    expect(html).not.toContain("Nada");
  });
});
