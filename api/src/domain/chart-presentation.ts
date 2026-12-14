/**
 * Cómo se presenta un gráfico fuera del dashboard (email de un informe). Reproduce el vocabulario de
 * `dashboard/src/domain/custom-chart-vocabulary.ts`, en español como el resto del email: el dashboard no se puede
 * importar desde el contexto de Docker de la API.
 */
import type { CustomMetricType } from "./metrics";

export interface StepNames {
  [stepType: string]: string;
}

const BUILT_IN_STEPS: StepNames = {
  llm: "Llamadas al modelo",
  tool: "Llamadas a herramientas",
  agent: "Ejecuciones del agente",
  retriever: "Búsquedas de documentos",
  unknown: "Otros pasos",
};

function humanize(id: string): string {
  const spaced = id.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[._\-/]+/g, " ").trim().toLowerCase();
  return spaced ? spaced[0]!.toUpperCase() + spaced.slice(1) : id;
}

/** Con desglose las etiquetas son valores del atributo; sin él son tipos de paso y llevan su nombre de negocio. */
export function pointLabel(label: string, groupByAttribute: string | null | undefined, names: StepNames): string {
  return groupByAttribute ? label : (names[label] ?? BUILT_IN_STEPS[label] ?? humanize(label));
}

const number = (value: number, digits = 0) => value.toLocaleString("es-ES", { maximumFractionDigits: digits });

export function formatValue(metric: CustomMetricType, value: number): string {
  if (metric === "error_rate") return `${number(value * 100, 1)} %`;
  if (metric === "count") return number(value, 3);
  if (metric.endsWith("_attribute")) return number(value, 2);
  return value >= 1000 ? `${number(value / 1000, 2)} s` : `${number(Math.round(value))} ms`;
}

/** El valor de un gráfico «número único»: conteos y totales se suman, mínimo y máximo se toman, el resto es la media. */
export function singleValue(metric: CustomMetricType, points: ReadonlyArray<{ value: number }>): number {
  if (!points.length) return 0;
  if (metric === "min_attribute") return Math.min(...points.map((p) => p.value));
  if (metric === "max_attribute") return Math.max(...points.map((p) => p.value));
  const sum = points.reduce((s, p) => s + p.value, 0);
  return metric === "count" || metric === "sum_attribute" ? sum : sum / points.length;
}
