<script setup lang="ts">
import { FONT } from "../type-scale";
import { computed, ref, watch } from "vue";
import { useQuasar } from "quasar";
import type { EChartsCoreOption } from "echarts/core";
import type { PromptVersionDto, VersionEvidenceDto } from "@contract";
import { formatCount, formatPercent } from "@/domain/format";
import { MIN_TRACES, compareVersions } from "@/domain/prompt-evidence";
import { useAsync } from "../composables/useAsync";
import { usePromptApi } from "../composables/usePromptApi";
import { chartColors } from "../chart-theme";
import { lazyMessages } from "../../domain/translate";
import { t } from "../i18n";
import Card from "./Card.vue";
import EChart from "./EChart.vue";
import ErrorBanner from "./ErrorBanner.vue";
import LoadingState from "./LoadingState.vue";
import Pill from "./Pill.vue";
import Select from "./Select.vue";
import EmptyState from "./EmptyState.vue";

/**
 * Pestaña «Performance» de un prompt: cómo va la versión elegida en la columna de la izquierda frente a otra, con la evidencia
 * de sus trazas (ADR-069). No lista versiones: la elegida ya se ve a la izquierda y la de referencia se cambia en el desplegable.
 */
const props = defineProps<{ experimentId: string; promptId: string; promptName: string; versions: PromptVersionDto[]; selected: number; parentVersion: number | null }>();

const api = usePromptApi();
const $q = useQuasar();

const RANGES = [
  { value: "24h", label: "24 hours", ms: 24 * 3600_000 },
  { value: "7d", label: "7 days", ms: 7 * 24 * 3600_000 },
  { value: "30d", label: "30 days", ms: 30 * 24 * 3600_000 },
];
const rangeKey = ref("7d");
const rangeOptions = RANGES.map((r) => ({ label: r.label, value: r.value }));
const rangeLabel = computed(() => RANGES.find((r) => r.value === rangeKey.value)!.label);
const evidence = useAsync((signal) => {
  const ms = RANGES.find((r) => r.value === rangeKey.value)!.ms;
  const to = new Date();
  return api.getEvidence(props.experimentId, props.promptId, { from: new Date(to.getTime() - ms), to }, signal);
});
watch(rangeKey, () => void evidence.run(), { immediate: true });

// por defecto, contra la versión de la que partió (o la anterior)
const compareWith = ref<number | null>(null);
watch(
  () => [props.selected, props.versions] as const,
  () => {
    compareWith.value = props.parentVersion ?? props.versions.find((v) => v.version < props.selected)?.version ?? null;
  },
  { immediate: true },
);
const compareOptions = computed(() => props.versions.filter((v) => v.version !== props.selected).map((v) => ({ label: `v${v.version}${v.message ? ` · ${v.message}` : ""}`, value: v.version })));

const evidenceOf = (version: number | null): VersionEvidenceDto | null => evidence.data.value?.versions.find((v) => v.version === version) ?? null;
const target = computed(() => evidenceOf(props.selected));
const base = computed(() => evidenceOf(compareWith.value));
/** Sin referencia con tráfico se enseñan solo las cifras de la elegida. */
const comparison = computed(() => (target.value ? compareVersions(base.value ?? target.value, target.value) : null));
const DIRECTION_LABEL = lazyMessages({ better: "promptDetailPage.better", worse: "promptDetailPage.worse", same: "promptDetailPage.no_change", unknown: "–" });

const causes = computed(() =>
  (target.value?.errorCauses ?? []).slice(0, 5).map((c) => ({ ...c, before: base.value ? (base.value.errorCauses.find((b) => b.id === c.id)?.traces ?? 0) : null })),
);
const maxCause = computed(() => Math.max(1, ...causes.value.map((c) => c.traces)));

/** Un punto es un día: con 24 horas no hay tendencia que dibujar. */
const showTrend = computed(() => rangeKey.value !== "24h" && target.value !== null);
const rate = (d: { traces: number; errorTraces: number }) => (d.traces > 0 ? Math.round((d.errorTraces / d.traces) * 1000) / 10 : null);
const trendLabel = computed(() => t("promptPerformance.errors_per_day_of", { version: props.selected }));
const trendOption = computed<EChartsCoreOption>(() => {
  const c = chartColors($q.dark.isActive);
  const days = target.value?.days ?? [];
  const line = (name: string, data: VersionEvidenceDto["days"], color: string) => ({ name, type: "line", data: data.map(rate), symbolSize: 6, connectNulls: true, lineStyle: { width: 2, color }, itemStyle: { color } });
  return {
    grid: { left: 6, right: 12, top: 30, bottom: 6, containLabel: true },
    legend: { top: 0, right: 0, textStyle: { color: c.muted } },
    tooltip: { trigger: "axis", confine: true, valueFormatter: (v: number | null) => (v === null || v === undefined ? "–" : `${v}%`) },
    xAxis: { type: "category", data: days.map((d) => d.day.slice(5, 10)), axisTick: { show: false }, axisLine: { lineStyle: { color: c.grid } }, axisLabel: { color: c.muted, fontSize: FONT.sm } },
    yAxis: { type: "value", min: 0, axisLabel: { color: c.muted, fontSize: FONT.sm, formatter: "{value}%" }, splitLine: { lineStyle: { color: c.grid } } },
    series: [line(`v${props.selected}`, days, c.danger), ...(base.value ? [line(`v${base.value.version}`, base.value.days, c.muted)] : [])],
  };
});

const tracesLink = computed(() => ({
  name: "conversations",
  params: { experimentId: props.experimentId },
  query: { group: "flat", prompt: props.promptName, pv: String(props.selected), range: rangeKey.value },
}));
</script>

<template>
  <div class="performance" data-testid="pane-performance">
    <div class="toolbar">
      <div class="title">
        <h3>{{ t("promptPerformance.how_is_performing", { version: selected }) }}</h3>
        <span v-if="target" class="muted small">{{ t("promptPerformance.traces_in_the_last", { traces: formatCount(target.traces), range: rangeLabel }) }}</span>
      </div>
      <template v-if="compareOptions.length > 0">
        <span class="muted">{{ t("promptPerformance.compare_with") }}</span>
        <div class="bar-select"><Select v-model="compareWith" :options="compareOptions" data-testid="perf-compare-with" /></div>
      </template>
      <div class="bar-select"><Select v-model="rangeKey" :options="rangeOptions" data-testid="behaviour-range" /></div>
    </div>

    <ErrorBanner v-if="evidence.error.value" :error="evidence.error.value" @retry="evidence.run()" />
    <LoadingState v-else-if="evidence.loading.value && !evidence.data.value" size="md" />
    <EmptyState v-else-if="!target" variant="compact" icon="insights" data-testid="behaviour-empty">
      {{ t("promptPerformance.no_trace_used", { version: selected, range: rangeLabel }) }} <code>compile()</code> {{ t("promptDetailPage.inside_a_traced_step") }}
    </EmptyState>
    <template v-else-if="comparison">
      <p v-if="compareWith !== null && !base" class="muted small" data-testid="behaviour-no-base">
        {{ t("promptPerformance.no_trace_used_base", { version: compareWith, range: rangeLabel }) }}
      </p>
      <p v-else-if="base && !comparison.reliable" class="warn-banner small" data-testid="behaviour-unreliable">
        {{ t("promptDetailPage.at_least_one_of_the_two", { min: MIN_TRACES }) }}
      </p>
      <div class="tiles" data-testid="behaviour-table">
        <div v-for="d in comparison.deltas" :key="d.key" class="tile" :data-testid="`delta-${d.key}`">
          <span class="eyebrow">{{ d.label.toUpperCase() }}</span>
          <div class="tile-value"><strong>{{ d.target }}</strong><span v-if="base" class="muted small">{{ t("promptDetailPage.was_value", { value: d.base }) }}</span></div>
          <template v-if="base">
            <Pill :class="d.direction" class="direction">{{ d.change }} · {{ DIRECTION_LABEL[d.direction] }}</Pill>
            <span v-if="d.note" class="muted small">{{ d.note }}</span>
          </template>
        </div>
      </div>

      <Card v-if="showTrend" data-testid="performance-trend">
        <strong>{{ t("promptPerformance.errors_day_by_day") }}</strong>
        <EChart :option="trendOption" height="180px" :label="trendLabel" />
      </Card>

      <Card data-testid="failures">
        <strong>{{ t("promptPerformance.what_failed_in", { version: selected }) }}</strong>
        <EmptyState v-if="causes.length === 0" variant="compact" icon="check_circle" data-testid="failures-empty">{{ t("promptPerformance.nothing_failed", { rate: formatPercent(target.errorRate) }) }}</EmptyState>
        <div v-for="f in causes" :key="f.id" class="failure" :data-testid="`cause-${f.id}`">
          <span class="failure-title">{{ f.title }}</span>
          <span class="failure-bar"><span :style="{ width: `${(f.traces / maxCause) * 100}%` }" /></span>
          <strong class="mono">{{ f.traces }}</strong>
          <span class="muted small failure-before">{{ f.before === null ? "" : f.before === 0 ? t("promptPerformance.new_in", { version: base!.version }) : t("promptPerformance.had", { version: base!.version, count: f.before }) }}</span>
        </div>
      </Card>
    </template>

    <div class="traces-link">
      <span class="muted small">{{ t("promptDetailPage.a_trace_counts_for_every_version") }}</span>
      <router-link :to="tracesLink" class="link" data-testid="traces-open-all">{{ t("promptDetailPage.open_the_traces_in_conversations") }}</router-link>
    </div>
  </div>
</template>

<style scoped>
.performance { display: flex; flex-direction: column; gap: 12px; }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.title { flex: 1; min-width: 0; }
.title h3 { margin: 0; font-size: var(--mt-fs-read); font-weight: 800; }
.muted { color: var(--mt-muted); }
.small { margin: 0; font-size: var(--mt-fs-md); }
.mono { font-family: var(--mt-mono); }
.eyebrow { font-family: var(--mt-mono); font-size: var(--mt-fs-sm); letter-spacing: 0.08em; color: var(--mt-faint); }
.bar-select { flex: none; width: 140px; }
.warn-banner { padding: 10px 14px; border-radius: var(--mt-radius-lg); background: var(--mt-warn-bg); color: var(--mt-warn-ink); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
.tile { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border: 1px solid var(--mt-line); border-radius: 10px; background: var(--mt-card); }
.tile-value { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.tile-value strong { font-size: var(--mt-fs-kpi); font-weight: 800; letter-spacing: -0.03em; }
.tile .mt-pill { align-self: flex-start; }
.direction.better { background: var(--mt-ok-bg); color: var(--mt-ok-ink); }
.direction.worse { background: var(--mt-err-bg); color: var(--mt-err-ink); }
.failure { display: flex; align-items: center; gap: 12px; min-height: 32px; }
.failure-title { flex: none; width: 260px; font-weight: 700; }
.failure-bar { flex: 1; height: 8px; border-radius: 4px; background: var(--mt-soft); }
.failure-bar span { display: block; height: 8px; border-radius: 4px; background: var(--mt-highlight); }
.failure-before { flex: none; width: 150px; }
.traces-link { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
</style>
