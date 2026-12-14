/** El contenido de un informe enviado por email: pestañas una debajo de otra, cada bloque a todo el ancho. */
import type { CustomMetricPoint, CustomMetricBucket, CustomChartType, CustomMetricType } from "./metrics";
import type { ReportBlockPosition } from "./metric-report";

export interface EmailChart {
  name: string;
  chartType: CustomChartType;
  metric: CustomMetricType;
  groupByAttribute: string | null;
  /** `null` = no se pudo calcular: en su sitio va un aviso y el email sale igual. */
  result: { points: CustomMetricPoint[]; timeseries: CustomMetricBucket[] } | null;
}

export type EmailBlock = ReportBlockPosition & ({ type: "chart" | "kpi"; chart: EmailChart } | { type: "text"; markdown: string });

export interface ReportEmail {
  reportName: string;
  experimentName: string;
  from: Date;
  to: Date;
  appUrl: string;
  tabs: Array<{ title: string; sections: Array<{ title: string | null; blocks: EmailBlock[] }> }>;
}

const MAX_KPIS_PER_ROW = 4;

export const isKpi = (b: EmailBlock) => b.type !== "text" && (b.type === "kpi" || b.chart.chartType === "number");

/** Filas del email en orden de lectura del grid: un bloque por fila, salvo los KPI seguidos, que la comparten. */
export function emailRows(blocks: EmailBlock[]): EmailBlock[][] {
  const rows: EmailBlock[][] = [];
  for (const block of [...blocks].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = rows.at(-1);
    if (last && isKpi(block) && isKpi(last[0]!) && last.length < MAX_KPIS_PER_ROW) last.push(block);
    else rows.push([block]);
  }
  return rows;
}
