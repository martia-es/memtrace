import { FONT } from "./type-scale";
import type { RunListItemDto } from "@contract";
import type { EChartsCoreOption } from "echarts/core";
import { aggregateTone, DEFAULT_TARGET_PASS_RATE, judgeChanged, judgeSignature, type AggregateTone } from "@/domain/evaluation";
import { formatPercent } from "@/domain/format";
import { chartColors } from "./chart-theme";
import { t } from "./i18n";

export type OfflineMetricKind = "passRate" | "average";

/** Objetivo de pass rate por nombre de evaluador (de `evaluator_targets`, ADR-108); los ausentes usan el valor por defecto. */
export type EvaluatorTargets = Readonly<Record<string, number>>;

export function targetFor(targets: EvaluatorTargets | undefined, name: string): number {
  return targets?.[name] ?? DEFAULT_TARGET_PASS_RATE;
}

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

export interface OfflineSeries {
  name: string;
  /** Un valor por run (mismo orden que `runs`); `null` si el run no tiene ese evaluador. */
  values: (number | null)[];
  /** Mismo orden que `values`: `true` si el juez de este punto no es el del run anterior que tenía este evaluador
   * (ADR-043), así que la subida/bajada respecto a ese punto no es una mejora/regresión del agente. */
  judgeChanged: boolean[];
}

export interface JudgeChangeNotice {
  evaluator: string;
  fromRun: string;
  toRun: string;
  from: string;
  to: string;
}

/** Runs completados, más antiguos primero, dentro del rango y (opcional) de un dataset. Los `running`
 * se excluyen: sus agregados son parciales y pintarían una caída falsa (ADR-034). */
export function selectOfflineRuns(runs: RunListItemDto[], range: { from: string; to: string }, datasetId: string | null): RunListItemDto[] {
  const from = Date.parse(range.from);
  const to = Date.parse(range.to);
  return runs
    .filter((r) => r.status === "completed")
    .filter((r) => !datasetId || r.datasetId === datasetId)
    .filter((r) => {
      const t = Date.parse(r.createdAt);
      return t >= from && t <= to;
    })
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

/** Una serie por evaluador. `passRate` (booleanos, 0-1) y `average` (numéricos) tienen escalas distintas,
 * por eso se grafican por separado. Los categóricos no tienen agregación todavía. */
export function buildOfflineSeries(runs: RunListItemDto[], kind: OfflineMetricKind): OfflineSeries[] {
  const names = new Set<string>();
  for (const r of runs) for (const a of r.aggregates) if ((kind === "passRate" ? a.passRate : a.average) !== null) names.add(a.name);
  return [...names].sort().map((name) => {
    let lastWithEvaluator: RunListItemDto["aggregates"][number] | undefined;
    const values: (number | null)[] = [];
    const changed: boolean[] = [];
    for (const r of runs) {
      const agg = r.aggregates.find((a) => a.name === name);
      values.push((agg ? (kind === "passRate" ? agg.passRate : agg.average) : null) ?? null);
      changed.push(judgeChanged(lastWithEvaluator, agg));
      if (agg) lastWithEvaluator = agg;
    }
    return { name, values, judgeChanged: changed };
  });
}

/** Un aviso por cada vez que el juez de un evaluador cambia entre dos runs consecutivos (ADR-043). */
export function judgeChangeNotices(runs: RunListItemDto[]): JudgeChangeNotice[] {
  const notices: JudgeChangeNotice[] = [];
  const names = new Set(runs.flatMap((r) => r.aggregates.map((a) => a.name)));
  for (const name of [...names].sort()) {
    let prev: { run: RunListItemDto; agg: RunListItemDto["aggregates"][number] } | undefined;
    for (const run of runs) {
      const agg = run.aggregates.find((a) => a.name === name);
      if (!agg) continue;
      if (prev && judgeChanged(prev.agg, agg)) {
        notices.push({ evaluator: name, fromRun: offlineRunLabel(prev.run), toRun: offlineRunLabel(run), from: judgeSignature(prev.agg)!, to: judgeSignature(agg)! });
      }
      prev = { run, agg };
    }
  }
  return notices;
}

export function offlineRunLabel(r: RunListItemDto): string {
  return `${r.name} · v${r.versionMajor}.${r.versionMinor}`;
}

export function offlineEvalChartOption(runs: RunListItemDto[], series: OfflineSeries[], kind: OfflineMetricKind, isDark: boolean, targets?: EvaluatorTargets): EChartsCoreOption {
  const c = chartColors(isDark);
  const isRate = kind === "passRate";
  const fmt = (v: number) => (isRate ? `${(v * 100).toFixed(1)} %` : v.toFixed(2));
  // una línea de objetivo por valor distinto: evaluadores con el mismo objetivo comparten línea
  const drawnTargets = new Set<number>();
  return {
    backgroundColor: "transparent",
    textStyle: { color: c.text },
    grid: { left: 6, right: 56, top: 32, bottom: 6, containLabel: true },
    legend: { top: 0, textStyle: { color: c.text, fontSize: FONT.sm } },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v: unknown) => (typeof v === "number" ? fmt(v) : "–"),
    },
    xAxis: {
      type: "category",
      data: runs.map(offlineRunLabel),
      axisLabel: { color: c.muted, fontSize: FONT.sm, hideOverlap: true },
      axisLine: { lineStyle: { color: c.grid } },
    },
    yAxis: {
      type: "value",
      ...(isRate ? { min: 0, max: 1 } : {}),
      axisLabel: { color: c.muted, fontSize: FONT.sm, formatter: (v: number) => (isRate ? `${Math.round(v * 100)} %` : String(v)) },
      splitLine: { lineStyle: { color: c.grid, type: "dashed" } },
    },
    series: series.map((s, i) => {
      const target = targetFor(targets, s.name);
      const drawTarget = isRate && !drawnTargets.has(target);
      if (drawTarget) drawnTargets.add(target);
      return {
      name: s.name,
      type: "line",
      connectNulls: false,
      symbolSize: 7,
      lineStyle: { width: 2.5, color: c.series[i % c.series.length] },
      itemStyle: { color: c.series[i % c.series.length] },
      ...(drawTarget
        ? { markLine: { silent: true, symbol: "none", label: { color: c.muted, fontSize: FONT.sm, position: "insideEndTop", formatter: t("offline-eval-chart-option.percent_target", { percent: pct(target) }) }, lineStyle: { color: c.ok, type: "dashed", opacity: 0.6 }, data: [{ yAxis: target }] } }
        : {}),
      // un rombo en el color de peligro marca dónde cambió el juez (ADR-043)
      data: s.values.map((value, idx) => (s.judgeChanged[idx] && value !== null ? { value, symbol: "diamond", symbolSize: 13, itemStyle: { color: c.danger } } : value)),
      };
    }),
  };
}

export type EvaluatorStatus = "improving" | "regressing" | "stable" | "judge-changed" | "first-run";

export interface EvaluatorSummary {
  name: string;
  kind: OfflineMetricKind;
  latest: number | null;
  /** Valor del run anterior que tenía este evaluador; `null` si es el primero. */
  previous: number | null;
  delta: number | null;
  status: EvaluatorStatus;
  /** Objetivo de pass rate de este evaluador (su score config, o el 80% por defecto). Solo tiene sentido en `passRate`. */
  target: number;
  /** Mismo umbral que las tarjetas KPI (≥objetivo ok, <50% mal). Los promedios no tienen escala conocida: `default`. */
  tone: AggregateTone;
  /** Scores del último run (items evaluados). */
  count: number;
  /** Solo `passRate`: items que pasaron / fallaron en el último run. */
  passed: number | null;
  failed: number | null;
  /** Valor en cada run que tenía este evaluador, más antiguo primero (para el sparkline). */
  history: number[];
}

/** Diferencias menores que esto se consideran ruido, no movimiento. */
const STABLE_EPSILON = 0.005;

/** Con qué se compara el último valor de cada evaluador: la run anterior (por defecto), la media del resto de runs del rango o una run concreta. */
export type ComparisonReference = { kind: "previous" } | { kind: "average" } | { kind: "run"; id: string };

/** Resumen por evaluador: el último valor frente a la referencia elegida. Pensado para la tabla de cabecera, no para gráficas. */
export function summarizeEvaluators(runs: RunListItemDto[], targets?: EvaluatorTargets, reference: ComparisonReference = { kind: "previous" }): EvaluatorSummary[] {
  const names = new Set<string>();
  for (const r of runs) for (const a of r.aggregates) names.add(a.name);
  const out: EvaluatorSummary[] = [];
  for (const name of [...names].sort()) {
    const withEvaluator = runs.flatMap((r) => r.aggregates.filter((a) => a.name === name).map((a) => ({ runId: r.id, agg: a })));
    const kind: OfflineMetricKind = withEvaluator.some((e) => e.agg.passRate !== null) ? "passRate" : "average";
    const value = (a: RunListItemDto["aggregates"][number] | undefined) => (a ? (kind === "passRate" ? a.passRate : a.average) : null);
    const valued = withEvaluator.filter((e) => value(e.agg) !== null);
    const latestEntry = valued[valued.length - 1];
    if (!latestEntry) continue;
    const latestAgg = latestEntry.agg;
    const others = valued.slice(0, -1);
    const latest = value(latestAgg);
    let previous: number | null = null;
    let prevAgg: RunListItemDto["aggregates"][number] | undefined;
    if (reference.kind === "average") {
      const values = others.map((e) => value(e.agg)!);
      previous = values.length ? values.reduce((x, y) => x + y, 0) / values.length : null;
    } else {
      const picked = reference.kind === "run" ? others.find((e) => e.runId === reference.id) : undefined;
      prevAgg = (picked ?? others[others.length - 1])?.agg;
      previous = prevAgg ? value(prevAgg) : null;
    }
    const hasReference = previous !== null;
    const delta = latest !== null && previous !== null ? latest - previous : null;
    let status: EvaluatorStatus;
    if (!hasReference) status = "first-run";
    else if (prevAgg && judgeChanged(prevAgg, latestAgg)) status = "judge-changed";
    else if (delta === null || Math.abs(delta) < STABLE_EPSILON) status = "stable";
    else status = delta > 0 ? "improving" : "regressing";
    const passed = kind === "passRate" && latestAgg.passRate !== null ? Math.round(latestAgg.passRate * latestAgg.count) : null;
    out.push({
      name,
      kind,
      latest,
      previous,
      delta,
      status,
      target: targetFor(targets, name),
      tone: aggregateTone(latestAgg, targetFor(targets, name)),
      count: latestAgg.count,
      passed,
      failed: passed === null ? null : latestAgg.count - passed,
      history: valued.map((e) => value(e.agg)!),
    });
  }
  return out;
}

export type VerdictLevel = "healthy" | "attention" | "failing" | "unknown";

export interface OfflineVerdict {
  level: VerdictLevel;
  title: string;
  detail: string;
}

/** Respuesta a "¿cómo va el sistema?": el peor de los evaluadores booleanos del último run manda. */
export function offlineVerdict(summary: EvaluatorSummary[]): OfflineVerdict {
  const rated = summary.filter((s) => s.kind === "passRate");
  if (!rated.length) return { level: "unknown", title: t("offline-eval-chart-option.no_pass_fail_evaluators_yet"), detail: t("offline-eval-chart-option.add_a_boolean_evaluator_e_g") };
  const failing = rated.filter((s) => s.tone === "negative");
  const regressing = rated.filter((s) => s.status === "regressing");
  const weak = rated.filter((s) => s.tone === "warning");
  const names = (list: EvaluatorSummary[]) => list.map((s) => s.name).join(", ");
  if (failing.length) return { level: "failing", title: t("offline-eval-chart-option.failing"), detail: t("offline-eval-chart-option.below_50_pass_rate_names", { names: names(failing) }) };
  if (regressing.length) return { level: "attention", title: t("offline-eval-chart-option.regressing"), detail: t("offline-eval-chart-option.lower_than_the_previous_run_names", { names: names(regressing) }) };
  if (weak.length) return { level: "attention", title: t("offline-eval-chart-option.needs_attention"), detail: t("offline-eval-chart-option.below_target_names", { names: names(weak) }) };
  return { level: "healthy", title: t("offline-eval-chart-option.healthy"), detail: t("offline-eval-chart-option.every_pass_fail_evaluator_meets_its") };
}

export interface OfflineAttentionItem {
  key: string;
  tone: "error" | "warn";
  title: string;
  text: string;
  cta: string;
  /** Run a abrir; con `compare` se comparan `compare[0]` (anterior) y `compare[1]` (último). */
  runId: string;
  compare?: [string, string];
}

/** Lo accionable del último run, como la lista "Needs attention" de Metrics: fallos, regresiones y juez cambiado. */
export function offlineAttention(runs: RunListItemDto[], summary: EvaluatorSummary[]): OfflineAttentionItem[] {
  const runsWith = (name: string) => runs.filter((r) => r.aggregates.some((a) => a.name === name && (a.passRate !== null || a.average !== null)));
  const items: OfflineAttentionItem[] = [];
  for (const s of summary) {
    const withEv = runsWith(s.name);
    const latest = withEv[withEv.length - 1];
    const prev = withEv[withEv.length - 2];
    if (!latest) continue;
    const label = offlineRunLabel(latest);
    if (s.kind === "passRate" && s.tone === "negative") {
      items.push({ key: `failing:${s.name}`, tone: "error", title: t("offline-eval-chart-option.name_passes_only_percent_of_items", { name: s.name, percent: formatPercent(s.latest ?? 0) }), text: t("offline-eval-chart-option.failed_of_count_items_failed_in", { failed: s.failed, count: s.count, label }), cta: t("offline-eval-chart-option.inspect"), runId: latest.id });
    } else if (s.status === "regressing" && prev) {
      items.push({ key: `regressing:${s.name}`, tone: "warn", title: t("offline-eval-chart-option.name_dropped_since_the_previous_run", { name: s.name }), text: t("offline-eval-chart-option.label_is_lower_than_previous", { label, previous: offlineRunLabel(prev) }), cta: t("offline-eval-chart-option.compare"), runId: latest.id, compare: [prev.id, latest.id] });
    } else if (s.kind === "passRate" && s.tone === "warning") {
      items.push({ key: `weak:${s.name}`, tone: "warn", title: t("offline-eval-chart-option.name_is_below_the_target_target", { name: s.name, target: pct(s.target) }), text: t("offline-eval-chart-option.percent_pass_rate_failed_of_count", { percent: formatPercent(s.latest ?? 0), failed: s.failed, count: s.count }), cta: t("offline-eval-chart-option.inspect"), runId: latest.id });
    }
    if (s.status === "judge-changed" && prev) {
      items.push({ key: `judge:${s.name}`, tone: "warn", title: t("offline-eval-chart-option.the_judge_for_name_changed", { name: s.name }), text: t("offline-eval-chart-option.results_are_not_comparable_with_the"), cta: t("offline-eval-chart-option.compare"), runId: latest.id, compare: [prev.id, latest.id] });
    }
  }
  return items.sort((a, b) => Number(b.tone === "error") - Number(a.tone === "error"));
}

/** Barras apiladas aprobados/fallados del último run por evaluador booleano: funciona con un solo run. */
export function passFailChartOption(summary: EvaluatorSummary[], isDark: boolean): EChartsCoreOption {
  const c = chartColors(isDark);
  const rated = summary.filter((s) => s.kind === "passRate");
  const bar = (name: string, color: string, pick: (s: EvaluatorSummary) => number) => ({
    name,
    type: "bar",
    stack: "items",
    barMaxWidth: 28,
    itemStyle: { color },
    label: { show: true, color: "#fff", fontSize: FONT.sm, fontWeight: 600, formatter: (p: { value: number }) => (p.value > 0 ? String(p.value) : "") },
    data: rated.map(pick),
  });
  return {
    backgroundColor: "transparent",
    textStyle: { color: c.text },
    grid: { left: 6, right: 16, top: 32, bottom: 6, containLabel: true },
    legend: { top: 0, textStyle: { color: c.text, fontSize: FONT.sm } },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: { type: "value", minInterval: 1, axisLabel: { color: c.muted, fontSize: FONT.sm }, splitLine: { lineStyle: { color: c.grid, type: "dashed" } } },
    yAxis: { type: "category", inverse: true, data: rated.map((s) => s.name), axisLabel: { color: c.text, fontSize: FONT.sm }, axisLine: { lineStyle: { color: c.grid } } },
    series: [bar(t("offline-eval-chart-option.passed"), c.ok, (s) => s.passed ?? 0), bar(t("offline-eval-chart-option.failed"), c.danger, (s) => s.failed ?? 0)],
  };
}
