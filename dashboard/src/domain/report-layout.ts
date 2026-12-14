/** Layout de un informe (ADR-107): pestañas → secciones → bloques, cada sección con su grid de 12 columnas. */

export interface ReportBlock {
  id: string;
  /** Clave que pide el grid; igual que `id`. La API la descarta. */
  i?: string;
  type: "chart" | "kpi" | "text";
  customMetricId?: string;
  markdown?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ReportSection {
  id: string;
  /** `null` = sin cabecera. */
  title: string | null;
  blocks: ReportBlock[];
}

export interface ReportTab {
  id: string;
  /** "" = sin nombre. */
  title: string;
  sections: ReportSection[];
}

export interface ReportLayout {
  tabs: ReportTab[];
}

/** Medidas del grid en píxeles: alto de una fila y separación entre bloques. */
export const ROW_HEIGHT = 48;
export const GRID_GAP = 12;
/** Alto en píxeles de un bloque de `rows` filas. */
export const blockHeight = (rows: number): number => rows * ROW_HEIGHT + (rows - 1) * GRID_GAP;

const SIZES: Record<ReportBlock["type"], { w: number; h: number }> = { chart: { w: 6, h: 6 }, kpi: { w: 3, h: 3 }, text: { w: 12, h: 2 } };

// `crypto.randomUUID` solo existe en contextos seguros y el dashboard puede servirse por http.
export const newId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const newSection = (title: string | null): ReportSection => ({ id: newId(), title, blocks: [] });

export const newTab = (title: string): ReportTab => ({ id: newId(), title, sections: [newSection(null)] });

/** Copia de trabajo para el grid. */
export function editableCopy(layout: ReportLayout): ReportLayout {
  const copy = JSON.parse(JSON.stringify(layout)) as ReportLayout;
  for (const block of allBlocks(copy)) block.i = block.id;
  return copy;
}

/** La barra de pestañas sobra mientras haya una sola sin nombre. */
export const showsTabBar = (layout: ReportLayout): boolean => layout.tabs.length > 1 || Boolean(layout.tabs[0]?.title);

export const allBlocks = (layout: ReportLayout): ReportBlock[] => layout.tabs.flatMap((t) => t.sections.flatMap((s) => s.blocks));

/** Sin bloques, pestañas ni secciones que enseñar. */
export const isBlank = (layout: ReportLayout): boolean =>
  !allBlocks(layout).length && !showsTabBar(layout) && layout.tabs.every((t) => t.sections.every((s) => s.title === null));

const COLUMNS = 12;

/** Primer hueco libre de arriba abajo, compartiendo fila solo con bloques de la misma altura: los KPI quedan en fila y las gráficas de dos en dos. */
function freeSpot(blocks: ReportBlock[], w: number, h: number): { x: number; y: number } {
  const overlaps = (x: number, y: number) => blocks.some((b) => x < b.x + b.w && b.x < x + w && y < b.y + b.h && b.y < y + h);
  const sameRow = (y: number) => blocks.every((b) => b.y + b.h <= y || y + h <= b.y || (b.y === y && b.h === h));
  for (let y = 0; ; y++) if (sameRow(y)) for (let x = 0; x + w <= COLUMNS; x++) if (!overlaps(x, y)) return { x, y };
}

export function addBlock(section: ReportSection, type: ReportBlock["type"], content: Pick<ReportBlock, "customMetricId" | "markdown">): void {
  const id = newId();
  const size = SIZES[type];
  section.blocks = [...section.blocks, { id, i: id, type, ...content, ...freeSpot(section.blocks, size.w, size.h), ...size }];
}

export function moveBlock(layout: ReportLayout, blockId: string, toSectionId: string): void {
  const sections = layout.tabs.flatMap((t) => t.sections);
  const from = sections.find((s) => s.blocks.some((b) => b.id === blockId));
  const to = sections.find((s) => s.id === toSectionId);
  const block = from?.blocks.find((b) => b.id === blockId);
  if (!from || !to || !block || from === to) return;
  from.blocks = from.blocks.filter((b) => b.id !== blockId);
  to.blocks = [...to.blocks, { ...block, ...freeSpot(to.blocks, block.w, block.h) }];
}

/** Intercambia un elemento con su vecino; fuera de rango no hace nada. */
export function shift<T>(items: T[], index: number, delta: -1 | 1): void {
  const other = index + delta;
  if (index < 0 || other < 0 || other >= items.length) return;
  [items[index], items[other]] = [items[other]!, items[index]!];
}
