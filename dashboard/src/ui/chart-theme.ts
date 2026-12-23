import { ref } from "vue";

export type ChartPreset = "accessible" | "sober";

/** Paletas cerradas que puede elegir la organización (R6). Solo cambian marca y series; error/ok/aviso no. */
export const CHART_PRESETS: Record<ChartPreset, { light: readonly string[]; dark: readonly string[] }> = {
  accessible: { light: ["#0072b2", "#e69f00", "#009e73", "#cc79a7", "#56b4e9", "#555555"], dark: ["#4aa3df", "#ffb52e", "#2fc79b", "#e59ac4", "#8fd0f5", "#b0b0b0"] },
  sober: { light: ["#1e3a5f", "#9a7b4f", "#3b6ea5", "#6f9bc8", "#b8a27f", "#64748b"], dark: ["#7aa6d8", "#c7a878", "#5b8fc9", "#9dc0e6", "#d9c6a5", "#8497b0"] },
};

const preset = ref<ChartPreset | null>(null);

/** Las gráficas que llaman a `chartColors` desde un `computed` se repintan solas. */
export function setChartPreset(next: ChartPreset | null): void {
  preset.value = next;
}

export interface ChartColors {
  text: string;
  muted: string;
  grid: string;
  primary: string;
  danger: string;
  /** Semantic good / caution colors for pass-fail charts. */
  ok: string;
  warn: string;
  accent: string;
  /** Monochrome scale for categorical series (pie slices, multi-series charts), darkest/lightest first. */
  series: readonly string[];
}

// Series categóricas del diseño Mediterráneo (ADR-048): turquesa, terracota, mar hondo, sol, arena y pizarra.
const SERIES_LIGHT = ["#00b3ad", "#ff6b4a", "#0a5c8f", "#ffb820", "#c9a27a", "#64748b"] as const;
const SERIES_DARK = ["#2bc4bd", "#ff8a6b", "#4c9bd6", "#ffc24d", "#d6b48c", "#8497b0"] as const;

export function chartColors(dark: boolean): ChartColors {
  const colors: ChartColors = dark
    ? { text: "#e6f4f2", muted: "#8fb0ac", grid: "rgba(255,255,255,0.10)", primary: "#2bc4bd", danger: "#ff6b88", ok: "#4ade80", warn: "#fbbf24", accent: "#ff8a6b", series: SERIES_DARK }
    : { text: "#0a2321", muted: "#4d6a67", grid: "rgba(10,35,33,0.08)", primary: "#00b3ad", danger: "#e11d48", ok: "#16a34a", warn: "#f59e0b", accent: "#ff6b4a", series: SERIES_LIGHT };
  const chosen = preset.value ? CHART_PRESETS[preset.value][dark ? "dark" : "light"] : null;
  return chosen ? { ...colors, primary: chosen[0]!, accent: chosen[1]!, series: chosen } : colors;
}
