<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import type { RunKindDto, RunListItemDto, ScoreAggregateDto } from "@contract";
import { computed, ref, watch } from "vue";
import { useQuasar } from "quasar";
import { useRoute, useRouter } from "vue-router";
import { formatDateTime, formatPercent } from "@/domain/format";
import { DEFAULT_PERIOD, asrTone, humanize, worstCategory } from "@/domain/agent-security";
import { aggregateTone, aggregatePillTone, aggregateValueLabel } from "@/domain/evaluation";
import { groupRuns } from "../run-groups";
import { buildOfflineSeries, offlineEvalChartOption, summarizeEvaluators, type EvaluatorSummary } from "../offline-eval-chart-option";
import EChart from "../components/EChart.vue";
import EmptyState from "../components/EmptyState.vue";
import OfflineRunSteps from "../components/OfflineRunSteps.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import FilterPill from "../components/FilterPill.vue";
import PageHeader from "../components/PageHeader.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import { useAssistantApi } from "../composables/useAssistantApi";
import { useExperimentRepo } from "../composables/useExperimentRepo";
import CommitLink from "../components/CommitLink.vue";
import Button from "../components/Button.vue";
import Checkbox from "../components/Checkbox.vue";
import Pill from "../components/Pill.vue";
import Pagination from "../components/Pagination.vue";
import DataTable from "../components/DataTable.vue";
import LoadingState from "../components/LoadingState.vue";
import Card from "../components/Card.vue";
import { t, tp } from "../i18n";

const PAGE_SIZE = 20;

const api = useTraceApi();
const router = useRouter();
const route = useRoute();
const repo = useExperimentRepo(() => route.params.experimentId as string);

const $q = useQuasar();

const runs = useAsync((signal) => api.listRuns(signal));
void runs.run();

const search = ref("");
const datasetId = ref<string | undefined>(undefined);
// el tipo vive en la URL (`?kind=redteam`): Security monitor enlaza aquí ya filtrado
const kind = ref<string | undefined>(typeof route.query.kind === "string" ? route.query.kind : undefined);
watch(kind, (value) => void router.replace({ query: { ...route.query, kind: value } }));
const page = ref(1);
watch([search, datasetId, kind], () => (page.value = 1));

// tipo de run (ADR-103): la lista vive en la API; un tipo nuevo necesita aquí su etiqueta y su tono
const KIND_TONE: Record<RunKindDto, "info" | "highlight"> = { quality: "info", redteam: "highlight" };
const KINDS: RunKindDto[] = ["quality", "redteam"];
const kindLabel = (k: RunKindDto) => t(`runsPage.kind_${k}`);
// ASR (tasa de éxito del ataque, ADR-103) de los runs de red team: sale del endpoint de seguridad, que solo conoce los 10 más recientes.
// Sin permiso de seguridad (403) o sin runs de red team no se pide ni se muestra la columna.
const assistantApi = useAssistantApi();
const security = useAsync((signal) => assistantApi.getSecurity(route.params.experimentId as string, DEFAULT_PERIOD, signal));
watch(
  () => (runs.data.value?.items ?? []).some((r) => r.kind === "redteam"),
  (any) => { if (any && !security.data.value) void security.run(); },
  { immediate: true },
);
const asrByRun = computed(() => new Map((security.data.value?.redteam.runs ?? []).map((r) => [r.runId, r])));
const showAsr = computed(() => kind.value === "redteam" && security.data.value !== null && security.data.value !== undefined);
const kindOptions = computed(() => KINDS.map((k) => ({ label: kindLabel(k), value: k as string })));

const datasetOptions = computed(() => {
  const seen = new Map<string, string>();
  for (const r of runs.data.value?.items ?? []) seen.set(r.datasetId, r.datasetName);
  return [...seen.entries()].map(([value, label]) => ({ label, value }));
});

const metricNames = computed(() => {
  const names = new Set<string>();
  for (const r of runs.data.value?.items ?? []) for (const a of r.aggregates) names.add(a.name);
  return [...names].sort();
});

const filtered = computed(() => {
  const all = groupRuns(runs.data.value?.items ?? []);
  const q = search.value.trim().toLowerCase();
  return all.filter((r) => (!q || r.name.toLowerCase().includes(q) || r.datasetName.toLowerCase().includes(q)) && (!datasetId.value || r.datasetId === datasetId.value) && (!kind.value || r.kind === kind.value));
});

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const items = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE));

function metricCell(r: RunListItemDto, metric: string): ScoreAggregateDto | null {
  return r.aggregates.find((a) => a.name === metric) ?? null;
}

// ---- tendencia y último vs anterior: solo runs completadas del filtro actual, la más antigua primero ----
const completed = computed(() => filtered.value.filter((r) => r.status === "completed").reverse());
const hasTrend = computed(() => completed.value.length >= 2);
const trendOption = computed(() => offlineEvalChartOption(completed.value, buildOfflineSeries(completed.value, "passRate"), "passRate", $q.dark.isActive));
const deltas = computed(() => summarizeEvaluators(completed.value).filter((s) => s.previous !== null));

function fmt(v: number | null, kind: EvaluatorSummary["kind"]): string {
  if (v === null) return "–";
  return kind === "passRate" ? formatPercent(v) : v.toFixed(2);
}
function deltaLabel(s: EvaluatorSummary): string {
  if (s.delta === null) return "–";
  const sign = s.delta > 0 ? "+" : "";
  return s.kind === "passRate" ? `${sign}${(s.delta * 100).toFixed(1)} pp` : `${sign}${s.delta.toFixed(2)}`;
}
const deltaClass = (s: EvaluatorSummary) => (s.status === "improving" ? "ok" : s.status === "regressing" ? "error" : "neutral");

// ---- compare: tick two completed runs and jump to the comparison (ADR-048); the first ticked is the baseline ----
const picked = ref<string[]>([]);
const isPicked = (r: RunListItemDto) => picked.value.includes(r.id);
function togglePick(r: RunListItemDto) {
  if (r.status !== "completed") return;
  picked.value = isPicked(r) ? picked.value.filter((id) => id !== r.id) : [...picked.value, r.id].slice(-2);
}
const pickedRuns = computed(() => picked.value.map((id) => runs.data.value?.items.find((r) => r.id === id)).filter((r): r is RunListItemDto => !!r));
const compare = () => {
  if (picked.value.length !== 2) return;
  void router.push({ name: "trends-compare", params: { experimentId: route.params.experimentId as string }, query: { compare: picked.value.join(",") } });
};

function openRun(run: RunListItemDto) {
  router.push({ name: "dataset-run", params: { datasetId: run.datasetId, runId: run.id } });
}
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.evaluations') }, { label: t('nav.runs') }]" icon="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" :title="t('nav.runs')" />

    <div class="toolbar">
      <FilterPill :label="t('runsPage.dataset')" :model-value="datasetId" :options="datasetOptions" @update:model-value="datasetId = $event" />
      <FilterPill :label="t('runsPage.kind')" :model-value="kind" :options="kindOptions" data-testid="kind-filter" @update:model-value="kind = $event" />
      <TextInput type="search" v-model="search" :placeholder="t('runsPage.filter_runs')" class="search" />
    </div>

    <section v-if="hasTrend" class="insights">
      <Card padding="none" block class="insight">
        <h2>{{ t("runsPage.score_trend") }}</h2>
        <EChart :option="trendOption" height="150px" :label="t('runsPage.pass_rate_per_evaluator_across_runs')" />
      </Card>
      <Card padding="none" block class="insight">
        <h2>{{ t("runsPage.latest_vs_previous_run") }}</h2>
        <div v-for="s in deltas" :key="s.name" class="delta-row">
          <span class="delta-name">{{ s.name }}</span>
          <span class="mono muted">{{ fmt(s.previous, s.kind) }} → <b class="ink">{{ fmt(s.latest, s.kind) }}</b></span>
          <Pill mono :tone="deltaClass(s)">{{ deltaLabel(s) }}</Pill>
        </div>
      </Card>
    </section>

    <ErrorBanner v-if="runs.error.value" :error="runs.error.value" @retry="runs.run()" />
    <LoadingState v-else-if="runs.loading.value && !runs.data.value" size="lg" />
    <OfflineRunSteps v-else-if="(runs.data.value?.items.length ?? 0) === 0" :to="{ name: 'datasets' }" />
    <EmptyState v-else-if="items.length === 0" icon="search_off" :title="t('runsPage.no_matches')">{{ t("runsPage.try_a_different_search_or_dataset") }}</EmptyState>

    <Card padding="none" block v-else class="table-card">
      <DataTable class="runs" sticky nowrap>
        <thead>
          <tr>
            <th class="pick" />
            <th>{{ t("runsPage.run") }}</th>
            <th>{{ t("runsPage.dataset") }}</th>
            <th>{{ t("runsPage.code_version") }}</th>
            <th>{{ t("runsPage.when") }}</th>
            <th v-for="m in metricNames" :key="m" class="center">{{ m }}</th>
            <th v-if="showAsr" :title="t('runsPage.asr_help')">{{ t("runsPage.asr") }}</th>
            <th class="num">{{ t("runsPage.items") }}</th>
            <th>{{ t("runsPage.status") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in items" :key="r.id" class="run-row" :class="{ picked: isPicked(r) }" tabindex="0" @click="openRun(r)" @keydown.enter="openRun(r)">
            <td class="pick" @click.stop>
              <Checkbox
               
                class="pick-box"
                data-testid="pick-run"
                :checked="isPicked(r)"
                :disabled="r.status !== 'completed'"
                :title="r.status !== 'completed' ? t('runsPage.only_completed_runs_can_be_compared') : undefined"
                :aria-label="t('runsPage.select_name_to_compare', { name: r.name })"
                @change="togglePick(r)" />
            </td>
            <td class="name">{{ r.name }} <Pill :tone="KIND_TONE[r.kind]" :data-testid="`run-kind-${r.id}`">{{ kindLabel(r.kind) }}</Pill> <Pill v-if="r.executions > 1" tone="info" :title="t('runsPage.count_of_expected_executions_of_the', { count: r.executions, expected: r.expected })" data-testid="executions-pill">× {{ r.executions }}</Pill></td>
            <td class="muted">{{ r.datasetName }} <span class="mono faint">v{{ r.versionMajor }}.{{ r.versionMinor }}</span></td>
            <td @click.stop><CommitLink :revision="r.revision" :repo="repo" :dirty="r.revisionDirty" /></td>
            <td class="muted">{{ formatDateTime(r.createdAt) }}</td>
            <td v-for="m in metricNames" :key="m" class="center">
              <Pill v-if="metricCell(r, m)" :tone="aggregatePillTone(aggregateTone(metricCell(r, m)!))">
                {{ aggregateValueLabel(metricCell(r, m)!) }}
              </Pill>
              <span v-else class="muted">–</span>
            </td>
            <td v-if="showAsr" :data-testid="`run-asr-${r.id}`">
              <template v-if="asrByRun.get(r.id)">
                <Pill :tone="asrTone(asrByRun.get(r.id)!.asr)">{{ asrByRun.get(r.id)!.asr === null ? "–" : formatPercent(asrByRun.get(r.id)!.asr!) }}</Pill>
                <span v-if="worstCategory(asrByRun.get(r.id)!)" class="muted small"> {{ humanize(worstCategory(asrByRun.get(r.id)!)!.category) }} {{ formatPercent(worstCategory(asrByRun.get(r.id)!)!.asr ?? 0) }}</span>
              </template>
              <span v-else class="muted">–</span>
            </td>
            <td class="num mono">{{ r.itemCount }}</td>
            <td>
              <Pill :tone="r.status === 'running' ? 'warn' : 'ok'" :title="r.status === 'running' ? t('runsPage.still_receiving_results_or_the_process') : undefined">{{ r.status === "running" ? t('runsPage.running') : t('runsPage.completed') }}</Pill>
            </td>
          </tr>
        </tbody>
      </DataTable>
    </Card>

    <div v-if="picked.length > 0" class="compare-bar" data-testid="compare-bar">
      <span class="compare-title">{{ tp("runsPage.selected", picked.length) }}</span>
      <span class="compare-sub">{{ picked.length === 2 ? t("runsPage.a_baseline_vs_b", { a: pickedRuns[0]?.name, b: pickedRuns[1]?.name }) : t("runsPage.pick_one_more_run_to_compare") }}</span>
      <div class="compare-actions">
        <Button variant="link" class="compare-clear" @click="picked = []">{{ t("runsPage.clear") }}</Button>
        <Button variant="primary" class="compare-go" data-testid="compare-go" :disabled="picked.length !== 2" @click="compare">{{ t("runsPage.compare_runs") }}</Button>
      </div>
    </div>

    <Pagination v-if="items.length > 0" v-model:page="page" :page-count="pageCount">{{ tp("runsPage.count", filtered.length) }}</Pagination>
  </div>
</template>

<style scoped>
.page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 24px 20px;
  background: var(--mt-bg);
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.search {
  width: 220px;
}
.insights {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: 12px;
  flex-shrink: 0;
}
.insight {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
}
.insight h2 {
  margin: 0;
  font-size: var(--mt-fs-md);
  font-weight: 800;
}
.delta-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 14px;
  align-items: center;
  padding: 7px 0;
  border-top: 1px solid var(--mt-line-2);
}
.delta-name {
  font-weight: 700;
}
.ink {
  color: var(--mt-ink);
  font-weight: 500;
}
.faint {
  color: var(--mt-faint);
  font-size: var(--mt-fs-sm);
}
.center {
  text-align: center;
}
.hint {
  margin: 0;
  font-size: var(--mt-fs-md);
}
.muted {
  color: var(--mt-muted);
}
.small {
  font-size: var(--mt-fs-sm);
}
.table-card {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0;
}

.num {
  text-align: right;
}
.name {
  font-weight: 800;
}
.run-row {
  cursor: pointer;
}
.run-row.picked {
  background: var(--mt-accent-tint);
}
.run-row:hover,
.run-row:focus-visible {
  background: var(--mt-soft-2);
  outline: none;
}

.pick {
  width: 18px;
  padding-right: 0;
}
.pick-box {
  accent-color: var(--mt-accent);
  cursor: pointer;
}
.pick-box:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.compare-bar {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 52px;
  padding: 0 18px;
  border-radius: var(--mt-radius-lg);
  background: var(--mt-ink);
  color: var(--mt-bg);
  flex-shrink: 0;
}
.compare-title {
  font-weight: 800;
}
.compare-sub {
  opacity: 0.75;
  font-size: var(--mt-fs-md);
}
.compare-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}




/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .toolbar { flex-wrap: wrap; } .search { width: 100%; } .insights { grid-template-columns: minmax(0, 1fr); }
}
</style>
