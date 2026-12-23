import { FONT } from "./type-scale";
import type { CustomMetricDefinitionDto, CustomMetricPointDto } from "@contract";
import type { EChartsCoreOption } from "echarts/core";
import { chartColors } from "./chart-theme";
import { NO_NAMES, formatMetricValue, presentPointLabel, type NameCatalog } from "@/domain/custom-chart-vocabulary";

type MetricResult = { points: CustomMetricPointDto[]; timeseries: { bucketStart: string; points: CustomMetricPointDto[] }[] };

/** Etiquetas de negocio para los puntos que son step types (sin desglose por atributo, ADR-057). */
export function presentResult(result: MetricResult, def: Pick<CustomMetricDefinitionDto, "groupByAttribute">, names: NameCatalog = NO_NAMES): MetricResult {
  const map = (p: CustomMetricPointDto) => ({ ...p, label: presentPointLabel(p.label, def, names) });
  return { points: result.points.map(map), timeseries: result.timeseries.map((b) => ({ ...b, points: b.points.map(map) })) };
}

/** Solo lo que se suma tiene total y porcentajes: sumar tasas o tiempos no significa nada. */
export const isAdditive = (metric: CustomMetricDefinitionDto["metric"]): boolean => metric === "count" || metric === "sum_attribute";

/** Las filas de la tabla bajo un donut: cada porción con su color, su valor y, si se puede sumar, su porcentaje. */
export function breakdownRows(points: CustomMetricPointDto[], metric: CustomMetricDefinitionDto["metric"], isDark: boolean) {
  const colors = chartColors(isDark).series;
  const total = points.reduce((sum, p) => sum + p.value, 0);
  return points.map((p, i) => ({
    label: p.label,
    color: colors[i % colors.length]!,
    value: formatMetricValue(metric, p.value),
    share: isAdditive(metric) && total ? `${Math.round((p.value / total) * 100)}%` : "",
  }));
}

/** Tendencia de una cifra: una línea gris sin ejes. */
export function sparklineOption(values: number[], isDark: boolean): EChartsCoreOption {
  return {
    backgroundColor: "transparent",
    grid: { left: 2, right: 2, top: 4, bottom: 4 },
    xAxis: { type: "category", show: false, data: values.map((_, i) => i) },
    yAxis: { type: "value", show: false },
    series: [{ type: "line", data: values, showSymbol: false, smooth: 0.3, silent: true, lineStyle: { width: 2, color: chartColors(isDark).muted } }],
  };
}

/** Opciones de ECharts a partir del resultado de un custom chart (ADR-027/030). Compartido entre el
 * builder (CustomChartsPanel) y la vista de un informe guardado (MetricReportView, ADR-035). */
export function customMetricChartOption(
  result: { points: CustomMetricPointDto[]; timeseries: { bucketStart: string; points: CustomMetricPointDto[] }[] },
  type: CustomMetricDefinitionDto["chartType"],
  isDark: boolean,
  metric: CustomMetricDefinitionDto["metric"] = "count",
  /** En un informe el donut lleva el total en el centro y sin etiquetas: el desglose va en una tabla debajo. */
  report = false,
): EChartsCoreOption {
  const c = chartColors(isDark);
  const fmt = (v: unknown) => formatMetricValue(metric, Number(v));
  const colors = c.series;

  if (type === "line" || type === "area") {
    const labels = [...new Set(result.timeseries.flatMap((b) => b.points.map((p) => p.label)))];
    const xData = result.timeseries.map((b) => new Date(b.bucketStart).toLocaleString());
    return {
      backgroundColor: "transparent",
      textStyle: { color: c.text },
      grid: { left: 6, right: 6, top: 28, bottom: 6, containLabel: true },
      // sin esto la leyenda usa los colores de ECharts y no casa con las líneas
      color: [...colors],
      legend: { top: 0, textStyle: { color: c.text, fontSize: FONT.sm } },
      tooltip: { trigger: "axis", valueFormatter: fmt },
      xAxis: { type: "category", data: xData, axisLabel: { color: c.muted, fontSize: FONT.sm }, axisLine: { lineStyle: { color: c.grid } } },
      yAxis: { type: "value", axisLabel: { color: c.muted, fontSize: FONT.sm, formatter: fmt }, splitLine: { lineStyle: { color: c.grid, type: "dashed" } } },
      series: labels.map((label, i) => ({
        name: label,
        type: "line",
        smooth: 0.3,
        showSymbol: false,
        areaStyle: type === "area" ? { opacity: 0.18, color: colors[i % colors.length] } : undefined,
        lineStyle: { width: 2.5, color: colors[i % colors.length] },
        data: result.timeseries.map((b) => b.points.find((p) => p.label === label)?.value ?? 0),
      })),
    };
  }

  if (type === "pie") {
    return {
      backgroundColor: "transparent",
      textStyle: { color: c.text },
      tooltip: { trigger: "item", valueFormatter: fmt },
      ...(report && isAdditive(metric)
        ? { title: { text: fmt(result.points.reduce((sum, p) => sum + p.value, 0)), left: "center", top: "middle", textStyle: { color: c.text, fontSize: FONT.xl, fontWeight: 800 } } }
        : {}),
      series: [
        {
          type: "pie",
          radius: report ? ["58%", "86%"] : ["40%", "70%"],
          data: result.points.map((p, i) => ({ name: p.label, value: p.value, itemStyle: { color: colors[i % colors.length] } })),
          label: report ? { show: false } : { color: c.text, fontSize: FONT.sm, fontWeight: 600 },
        },
      ],
    };
  }

  // bar (default)
  return {
    backgroundColor: "transparent",
    textStyle: { color: c.text },
    grid: { left: 6, right: 6, top: 16, bottom: 6, containLabel: true },
    tooltip: { trigger: "axis", valueFormatter: fmt },
    xAxis: { type: "category", data: result.points.map((p) => p.label), axisLabel: { color: c.muted, fontSize: FONT.sm }, axisLine: { lineStyle: { color: c.grid } } },
    yAxis: { type: "value", axisLabel: { color: c.muted, fontSize: FONT.sm, formatter: fmt }, splitLine: { lineStyle: { color: c.grid, type: "dashed" } } },
    series: [
      {
        type: "bar",
        barMaxWidth: 44,
        data: result.points.map((p, i) => ({ value: p.value, itemStyle: { color: colors[i % colors.length], borderRadius: [4, 4, 0, 0] } })),
      },
    ],
  };
}
