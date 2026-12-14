/** El contenido de un informe enviado por email: pestañas una debajo de otra, con las columnas del grid. */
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

/** Árbol de filas y columnas equivalente al grid: el email solo sabe maquetar con tablas anidadas. */
export type GridNode<T> =
  | { kind: "block"; block: T }
  | { kind: "stack"; children: GridNode<T>[] }
  | { kind: "columns"; columns: Array<{ x: number; w: number; node: GridNode<T> | null }> };

/** Agrupa los elementos cuyos intervalos se solapan; cada grupo queda separado de los demás por un corte limpio. */
function cluster<T>(items: T[], start: (t: T) => number, size: (t: T) => number) {
  const groups: Array<{ start: number; end: number; items: T[] }> = [];
  for (const item of [...items].sort((a, b) => start(a) - start(b))) {
    const current = groups.at(-1);
    if (current && start(item) < current.end) {
      current.items.push(item);
      current.end = Math.max(current.end, start(item) + size(item));
    } else groups.push({ start: start(item), end: start(item) + size(item), items: [item] });
  }
  return groups;
}

/** `left` y `width` son el hueco (en columnas del grid) que ocupa el árbol: los espacios en blanco se conservan. */
export function gridTree<T extends ReportBlockPosition>(blocks: T[], left = 0, width = 12): GridNode<T> {
  const rows = cluster(blocks, (b) => b.y, (b) => b.h);
  if (rows.length > 1) return { kind: "stack", children: rows.map((r) => gridTree(r.items, left, width)) };

  const columns = cluster(blocks, (b) => b.x, (b) => b.w);
  const fills = columns.length === 1 && columns[0]!.start === left && columns[0]!.end === left + width;
  if (fills) {
    // ni filas ni columnas que cortar: uno debajo de otro
    if (blocks.length === 1) return { kind: "block", block: blocks[0]! };
    return { kind: "stack", children: [...blocks].sort((a, b) => a.y - b.y || a.x - b.x).map((block) => ({ kind: "block", block })) };
  }

  const out: Array<{ x: number; w: number; node: GridNode<T> | null }> = [];
  let at = left;
  for (const c of columns) {
    if (c.start > at) out.push({ x: at, w: c.start - at, node: null });
    out.push({ x: c.start, w: c.end - c.start, node: gridTree(c.items, c.start, c.end - c.start) });
    at = c.end;
  }
  if (at < left + width) out.push({ x: at, w: left + width - at, node: null });
  return { kind: "columns", columns: out };
}
