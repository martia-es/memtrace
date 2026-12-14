/** Dibuja un gráfico de un informe como PNG en el servidor: ECharts genera el SVG y resvg lo convierte. */
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import * as echarts from "echarts";
import { formatValue, pointLabel, type StepNames } from "@/domain/chart-presentation";
import type { EmailChart } from "@/domain/report-email";

// Tema claro del dashboard (`chart-theme.ts`): un email no sigue el tema de quien lo lee.
const TEXT = "#0a2321";
const MUTED = "#4d6a67";
const GRID = "rgba(10,35,33,0.08)";
const SERIES = ["#00b3ad", "#ff6b4a", "#0a5c8f", "#ffb820", "#c9a27a", "#64748b"];
export const seriesColor = (i: number) => SERIES[i % SERIES.length]!;

type DrawnChart = EmailChart & { result: NonNullable<EmailChart["result"]> };
const FAMILY = "Plus Jakarta Sans";

// la imagen de contenedor no trae fuentes del sistema: van con la API (`assets/fonts`, OFL)
const FONT_FILES = ["PlusJakartaSans_400Regular.ttf", "PlusJakartaSans_700Bold.ttf"].map((f) => path.join(process.cwd(), "assets", "fonts", f));

function chartOption(chart: DrawnChart, names: StepNames): echarts.EChartsCoreOption {
  const fmt = (v: unknown) => formatValue(chart.metric, Number(v));
  const label = (l: string) => pointLabel(l, chart.groupByAttribute, names);
  const { timeseries } = chart.result;
  const labels = [...new Set(timeseries.flatMap((b) => b.points.map((p) => p.label)))];
  const x = timeseries.map((b) => new Date(b.bucketStartMs).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }));
  return {
    animation: false,
    textStyle: { color: TEXT, fontFamily: FAMILY },
    grid: { left: 6, right: 12, top: 28, bottom: 6, containLabel: true },
    legend: { top: 0, data: labels.map(label), textStyle: { color: TEXT, fontSize: 11 } },
    xAxis: { type: "category", data: x, axisLabel: { color: MUTED, fontSize: 11 }, axisLine: { lineStyle: { color: GRID } } },
    yAxis: { type: "value", axisLabel: { color: MUTED, fontSize: 11, formatter: fmt }, splitLine: { lineStyle: { color: GRID, type: "dashed" } } },
    series: labels.map((l, i) => ({
      name: label(l),
      type: "line",
      smooth: 0.3,
      showSymbol: false,
      areaStyle: chart.chartType === "area" ? { opacity: 0.18, color: seriesColor(i) } : undefined,
      lineStyle: { width: 2.5, color: seriesColor(i) },
      itemStyle: { color: seriesColor(i) },
      data: timeseries.map((b) => b.points.find((p) => p.label === l)?.value ?? 0),
    })),
  };
}

/** Solo líneas y áreas: el resto va como HTML. `width` y `height` son los del email; la imagen sale al doble de resolución. */
export function renderChartPng(chart: DrawnChart, names: StepNames, width: number, height: number): Buffer {
  const instance = echarts.init(null, null, { renderer: "svg", ssr: true, width, height });
  try {
    instance.setOption(chartOption(chart, names));
    const svg = instance.renderToSVGString();
    return new Resvg(svg, { fitTo: { mode: "zoom", value: 2 }, background: "#ffffff", font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: FAMILY } }).render().asPng();
  } finally {
    instance.dispose();
  }
}
