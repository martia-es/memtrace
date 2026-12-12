<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useQuasar } from "quasar";
import type { EChartsCoreOption } from "echarts/core";
import type { BreakdownResponse, MonthCostDto } from "@contract";
import { costTrendOf, type CostTrendState } from "@/domain/cost-trend";
import { formatCostUsd } from "@/domain/format";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import { chartColors } from "../chart-theme";
import Card from "./Card.vue";
import EChart from "./EChart.vue";
import Pill from "./Pill.vue";
import SegmentedControl from "./SegmentedControl.vue";
import { t, tp } from "../i18n";
import { tr, lazyMessages } from "../../domain/translate";

/**
 * Overview › Summary: gasto del mes, previsión a fin de mes y en qué se va. El mes es siempre el natural (no sigue al rango del
 * Overview) porque el presupuesto es mensual. La previsión es la misma regla que el aviso por email (ADR-086).
 */
const props = defineProps<{ cost: MonthCostDto; budgetUsd: number | null; now: Date; canSetBudget: boolean }>();
defineEmits<{ setBudget: [] }>();

const route = useRoute();
const router = useRouter();
const api = useTraceApi();
const $q = useQuasar();
const trend = computed(() => costTrendOf(props.cost, props.budgetUsd === null ? null : { monthlyUsd: props.budgetUsd }, props.now));

const usd = (v: number | null) => formatCostUsd(v) ?? "$0";
const budgetOf = computed(() => trend.value.monthlyUsd);
const STATES: Record<CostTrendState, { tone: "ok" | "warn" | "error" | "neutral"; label: string }> = {
  on_track: { tone: "ok", get label() { return t("costTrendCard.on_track"); } },
  forecast: { tone: "warn", get label() { return t("costTrendCard.forecast_over_budget"); } },
  exceeded: { tone: "error", get label() { return t("costTrendCard.exceeded"); } },
  early: { tone: "neutral", get label() { return t("costTrendCard.too_early_to_project"); } },
  no_budget: { tone: "neutral", get label() { return t("costTrendCard.no_budget_set"); } },
};
const state = computed(() => STATES[trend.value.state]);
const summary = computed(() => {
  const t = trend.value;
  if (t.state === "exceeded") return tr("costTrendCard.spent_spent_of_budget_the_budget", { spent: usd(t.spentUsd), budget: usd(t.monthlyUsd) });
  if (t.state === "forecast") return tr("costTrendCard.at_this_pace_the_month_ends", { projected: usd(t.projectedUsd), over: usd(t.overUsd), crossing: t.crossLabel ? tr("costTrendCard.crossing_it_around_when", { when: t.crossLabel }) : "" });
  if (t.state === "early") return tr("costTrendCard.the_projection_starts_after_three_days");
  if (t.state === "no_budget") return tr("costTrendCard.at_this_pace_the_month_ends2", { projected: usd(t.projectedUsd) });
  return tr("costTrendCard.at_this_pace_the_month_ends3", { projected: usd(t.projectedUsd), budget: usd(t.monthlyUsd) });
});
const chartLabel = computed(() =>
  tr("costTrendCard.cumulative_spend_this_month_spent_so", {
    spent: usd(trend.value.spentUsd),
    projected: trend.value.projectedUsd === null ? "" : tr("costTrendCard.projected_amount_at_month_end", { amount: usd(trend.value.projectedUsd) }),
    budget: budgetOf.value === null ? tr("costTrendCard.with_no_budget_set") : tr("costTrendCard.against_a_amount_budget", { amount: usd(budgetOf.value) }),
  }),
);

// ---- gráfica: un punto por día del mes; sin gasto no se dibuja
const hasSpend = computed(() => trend.value.spentUsd > 0);
const chartOption = computed<EChartsCoreOption>(() => {
  const d = trend.value;
  const c = chartColors($q.dark.isActive);
  const days = Array.from({ length: d.daysInMonth }, (_, i) => i + 1);
  const today = Math.min(d.daysInMonth, Math.max(1, Math.ceil(d.elapsedDays)));
  const perDay = new Map(d.bars.map((b) => [b.day, b.costUsd]));
  // spent[0] es el origen; spent[n] es el acumulado al acabar el día n
  const total = days.map((day) => (day <= today ? (d.spent[day]?.y ?? d.spentUsd) : null));
  const projected = days.map((day) => {
    if (!d.projection.length || d.projectedUsd === null || day < today) return null;
    return day === today ? d.spentUsd : d.spentUsd + ((d.projectedUsd - d.spentUsd) * (day - today)) / (d.daysInMonth - today);
  });
  const top = Math.max(d.monthlyUsd ?? 0, d.projectedUsd ?? 0, d.spentUsd) * 1.2;
  const axis = { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: c.muted, fontSize: 11 } };
  const marks = [
    ...(d.monthlyUsd === null ? [] : [{ yAxis: d.monthlyUsd, lineStyle: { color: c.danger, type: "dashed" }, label: { formatter: t("costTrendCard.budget_amount", { amount: usd(d.monthlyUsd) }), position: "insideEndTop", color: c.danger } }]),
    ...(d.projection.length ? [{ xAxis: today - 1, lineStyle: { color: c.muted, type: "dotted" }, label: { formatter: t("costTrendCard.today"), color: c.muted } }] : []),
  ];
  return {
    grid: { left: 6, right: 12, top: 20, bottom: 6, containLabel: true },
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: $q.dark.isActive ? "#16221a" : "#ffffff",
      borderColor: c.grid,
      textStyle: { color: c.text, fontSize: 12 },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const i = params[0]!.dataIndex;
        const value = total[i] ?? projected[i];
        const lines = [`<b>${d.monthLabel} ${i + 1}</b>`];
        if (total[i] !== null) lines.push(`${t("costTrendCard.per_day")}: ${usd(perDay.get(i + 1) ?? 0)}`);
        if (value !== null && value !== undefined) lines.push(`${t(total[i] === null ? "costTrendCard.projected" : "costTrendCard.spent")}: ${usd(value)}`);
        return lines.join("<br>");
      },
    },
    xAxis: { type: "category", data: days.map((day) => `${d.monthLabel} ${day}`), ...axis, axisLine: { lineStyle: { color: c.grid } } },
    yAxis: { type: "value", min: 0, max: top, interval: top / 4, ...axis, axisLabel: { ...axis.axisLabel, formatter: (v: number) => usd(v) }, splitLine: { lineStyle: { color: c.grid } } },
    series: [
      { type: "bar", barMaxWidth: 14, data: days.map((day) => perDay.get(day) ?? null), itemStyle: { color: c.primary, opacity: 0.25 } },
      { type: "line", data: total, showSymbol: false, lineStyle: { width: 2, color: c.primary }, itemStyle: { color: c.primary }, markLine: { symbol: "none", silent: true, data: marks } },
      { type: "line", data: projected, showSymbol: false, lineStyle: { width: 2, type: "dotted", color: c.warn }, itemStyle: { color: c.warn } },
    ],
  };
});

// ---- en qué se va: el mismo reparto que Overview › Breakdown, del día 1 a hoy
type Group = BreakdownResponse["groupBy"];
const GROUPS = [
  { value: "user", get label() { return t("costTrendCard.user"); }, testid: "cost-group-user" },
  { value: "prompt_version", get label() { return t("costTrendCard.prompt_version"); }, testid: "cost-group-prompt_version" },
  { value: "environment", get label() { return t("costTrendCard.environment"); }, testid: "cost-group-environment" },
];
const groupBy = ref<Group>("user");
const setGroup = (g: unknown) => { if (GROUPS.some((o) => o.value === g)) groupBy.value = g as Group; };
const split = useAsync((signal) => api.getBreakdown({ from: new Date(`${props.cost.month.slice(0, 10)}T00:00:00Z`).toISOString(), to: props.now.toISOString(), groupBy: groupBy.value }, signal));
watch(groupBy, () => void split.run(), { immediate: true });
const SHOWN = 4;
const rows = computed(() => {
  const items = (split.data.value?.items ?? []).map((i) => ({ name: i.key, cost: i.costUsd ?? 0 })).filter((i) => i.cost > 0).sort((a, b) => b.cost - a.cost);
  const total = items.reduce((s, i) => s + i.cost, 0);
  const head = items.slice(0, SHOWN);
  const rest = items.slice(SHOWN);
  const all = rest.length ? [...head, { name: tp("costTrendCard.other", rest.length), cost: rest.reduce((s, i) => s + i.cost, 0), other: true }] : head;
  const top = Math.max(0, ...all.map((r) => r.cost));
  return all.map((r) => ({ ...r, other: "other" in r, share: total > 0 ? Math.round((r.cost / total) * 100) : 0, width: top > 0 ? Math.max(2, Math.round((r.cost / top) * 100)) : 0 }));
});
const EMPTY: Record<Group, string> = lazyMessages({
  user: "costTrendCard.users_show_up_when_the_agent",
  prompt_version: "costTrendCard.versions_show_up_when_the_agent",
  environment: "costTrendCard.environments_show_up_when_the_agent",
});
const openBreakdown = () => router.push({ name: "overview-breakdown", params: { experimentId: route.params.experimentId as string }, query: { groupBy: groupBy.value } });
const groupLabel = computed(() => GROUPS.find((g) => g.value === groupBy.value)!.label);
</script>

<template>
  <div class="cost-row" data-testid="cost-trend">
    <Card as="section" gap="sm" class="trend" :aria-label="t('costTrendCard.spend_this_month')">
      <div class="head">
        <h2>{{ t("costTrendCard.spend_this_month") }}</h2>
        <span class="note">{{ t("costTrendCard.month_1_days_estimate_from_the", { month: trend.monthLabel, days: trend.daysInMonth }) }}</span>
        <span class="spacer" />
        <Pill :tone="hasSpend ? state.tone : 'neutral'" dot data-testid="cost-state">{{ hasSpend ? state.label : t("costTrendCard.no_spend_yet") }}</Pill>
      </div>

      <div class="stats">
        <div class="stat"><span class="label">{{ t("costTrendCard.spent_day_day_of_days", { day: Math.ceil(trend.elapsedDays), days: trend.daysInMonth }) }}</span><strong data-testid="cost-spent">{{ usd(trend.spentUsd) }}</strong></div>
        <div class="stat" :class="trend.state"><span class="label">{{ t("costTrendCard.projected_at_month_end") }}</span><strong data-testid="cost-projected">{{ trend.projectedUsd === null ? "–" : usd(trend.projectedUsd) }}</strong></div>
        <div class="stat"><span class="label">{{ t("costTrendCard.budget") }}</span><strong v-if="budgetOf !== null">{{ usd(budgetOf) }}</strong><strong v-else class="none">{{ t("costTrendCard.none") }}</strong><a v-if="budgetOf === null && canSetBudget" class="link" data-testid="cost-set-budget" @click="$emit('setBudget')">{{ t("costTrendCard.set_a_budget") }}</a></div>
      </div>
      <template v-if="hasSpend">
        <p class="summary" data-testid="cost-summary">{{ summary }}</p>
        <EChart :option="chartOption" height="220px" :label="chartLabel" data-testid="cost-chart" />
        <div class="legend" aria-hidden="true">
          <span><i class="key spent-key" />{{ t("costTrendCard.spent") }}</span><span v-if="trend.projection.length"><i class="key proj-key" />{{ t("costTrendCard.projected") }}</span><span v-if="budgetOf !== null"><i class="key budget-key" />{{ t("costTrendCard.budget2") }}</span><span><i class="key bar-key" />{{ t("costTrendCard.per_day") }}</span>
        </div>
      </template>
      <div v-else class="no-spend" data-testid="cost-no-spend">
        <strong>{{ t("costTrendCard.no_spend_this_month") }}</strong>
        <span>{{ t("costTrendCard.the_chart_appears_with_the_first") }}</span>
      </div>
    </Card>

    <Card as="section" gap="sm" class="split" :aria-label="t('costTrendCard.where_it_goes')">
      <div class="head"><h2>{{ t("costTrendCard.where_it_goes") }}</h2></div>
      <SegmentedControl :options="GROUPS" :model-value="groupBy" :aria-label="t('costTrendCard.group_the_spend_by')" data-testid="cost-group" @update:model-value="setGroup" />
      <div class="rows">
        <div v-for="r in rows" :key="r.name" class="item" data-testid="cost-split-row">
          <div class="line"><span class="name" :class="{ muted: r.other }">{{ r.name }}</span><span class="val">{{ usd(r.cost) }} <span class="share">· {{ r.share }}%</span></span></div>
          <div class="track"><div class="fill" :class="{ other: r.other }" :style="{ width: `${r.width}%` }" /></div>
        </div>
        <p v-if="!rows.length && !split.loading.value" class="empty" data-testid="cost-split-empty">{{ EMPTY[groupBy] }}</p>
      </div>
      <a class="link" data-testid="cost-open-breakdown" @click="openBreakdown">{{ t("costTrendCard.open_breakdown_group", { group: groupLabel }) }}</a>
    </Card>
  </div>
</template>

<style scoped>
.cost-row { display: grid; grid-template-columns: minmax(0, 8fr) minmax(0, 4fr); gap: 12px; }
@media (max-width: 1100px) { .cost-row { grid-template-columns: minmax(0, 1fr); } }
.head { display: flex; align-items: center; gap: 12px; }
.head h2 { margin: 0; font-size: 14px; font-weight: 800; }
.note { font-size: 11.5px; color: var(--mt-muted); }
.spacer { flex: 1; }
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.stat { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: var(--mt-radius-sm); background: var(--mt-soft-2); }
.stat .label { font-size: 11px; font-weight: 700; letter-spacing: 0.04em; color: var(--mt-muted); }
.stat strong { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
.stat strong.none { color: var(--mt-muted); }
.stat .link { font-size: 12px; }
.stat.forecast { background: var(--mt-warn-bg); }
.stat.forecast .label, .stat.forecast strong { color: var(--mt-warn-ink); }
.stat.exceeded { background: var(--mt-err-bg); }
.stat.exceeded .label, .stat.exceeded strong { color: var(--mt-err-ink); }
.summary { margin: 0; font-size: 12.5px; color: var(--mt-muted); }
.no-spend { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 28px; text-align: center; font-size: 12px; color: var(--mt-muted); border: 1px dashed var(--mt-line-2); border-radius: var(--mt-radius-sm); }
.no-spend strong { font-size: 13px; color: var(--mt-ink); }
.legend { display: flex; gap: 14px; font-size: 11.5px; color: var(--mt-muted); }
.legend span { display: flex; align-items: center; gap: 5px; }
.key { display: inline-block; width: 14px; height: 0; border-top: 3px solid; }
.spent-key { border-color: var(--mt-accent); }
.proj-key { border-top-style: dotted; border-color: var(--mt-warn); }
.budget-key { border-top-width: 2px; border-top-style: dashed; border-color: var(--mt-err); }
.bar-key { height: 9px; width: 9px; border: 0; border-radius: 2px; background: var(--mt-accent-soft); }

.split { min-height: 0; }
.rows { display: flex; flex-direction: column; flex: 1; }
.item { display: flex; flex-direction: column; gap: 6px; padding: 10px 0; border-top: 1px solid var(--mt-line-2); }
.line { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.name { font: 500 12px var(--mt-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.name.muted { color: var(--mt-muted); }
.val { font: 500 12px var(--mt-mono); white-space: nowrap; }
.share { color: var(--mt-muted); font-weight: 400; }
.track { height: 6px; border-radius: 3px; background: var(--mt-line-2); }
.fill { height: 6px; border-radius: 3px; background: var(--mt-accent); }
.fill.other { background: var(--mt-muted); }
.empty { margin: 0; padding: 12px 0; font-size: 12.5px; color: var(--mt-muted); border-top: 1px solid var(--mt-line-2); }
.link { font-size: 12px; font-weight: 700; color: var(--mt-accent-text); cursor: pointer; }
</style>
