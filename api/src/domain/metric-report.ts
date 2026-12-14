/** Layout de un informe (ADR-107): pestañas → secciones → bloques, cada sección con su grid de 12 columnas. */

export interface ReportBlockPosition {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ReportBlock = ReportBlockPosition & ({ type: "chart" | "kpi"; customMetricId: string } | { type: "text"; markdown: string });

export interface ReportSection {
  id: string;
  /** `null` = sin cabecera. */
  title: string | null;
  blocks: ReportBlock[];
}

export interface ReportTab {
  id: string;
  /** "" = sin nombre (con una sola pestaña así no se pinta la barra). */
  title: string;
  sections: ReportSection[];
}

export interface ReportLayout {
  tabs: ReportTab[];
}

export function emptyReportLayout(): ReportLayout {
  return { tabs: [{ id: "tab-1", title: "", sections: [{ id: "section-1", title: null, blocks: [] }] }] };
}

/** Bloques con gráfico en orden de lectura: pestaña, sección y posición en el grid. */
export function chartBlocksInOrder(layout: ReportLayout): Array<ReportBlock & { customMetricId: string }> {
  return layout.tabs.flatMap((tab) =>
    tab.sections.flatMap((section) =>
      section.blocks
        .filter((b): b is ReportBlock & { type: "chart" | "kpi"; customMetricId: string } => b.type !== "text")
        .sort((a, b) => a.y - b.y || a.x - b.x),
    ),
  );
}

/** Quita los bloques cuyo gráfico guardado ya no existe. */
export function pruneMissingCharts(layout: ReportLayout, known: ReadonlySet<string>): ReportLayout {
  return {
    tabs: layout.tabs.map((tab) => ({
      ...tab,
      sections: tab.sections.map((section) => ({
        ...section,
        blocks: section.blocks.filter((b) => b.type === "text" || known.has(b.customMetricId)),
      })),
    })),
  };
}
