<script setup lang="ts">
import type { RunListItemDto } from "@contract";
import { computed, ref } from "vue";
import type { RangeParams } from "@/application/trace-api";
import { selectOfflineRuns, type EvaluatorTargets } from "../offline-eval-chart-option";
import { groupRuns } from "../run-groups";
import { useAsync } from "../composables/useAsync";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import EmptyState from "./EmptyState.vue";
import ErrorBanner from "./ErrorBanner.vue";
import Select from "./Select.vue";
import OfflineCompareView from "./OfflineCompareView.vue";
import OfflineRunView from "./OfflineRunView.vue";
import OfflineTrendView from "./OfflineTrendView.vue";
import FormField from "./FormField.vue";
import LoadingState from "./LoadingState.vue";
import Button from "./Button.vue";
import { t } from "../i18n";

const props = defineProps<{ experimentId: string; range: RangeParams; /** baseline and candidate to compare, from the Evaluations run list */ compareIds?: [string, string] | null }>();

const api = useTraceApi();
const identityApi = useIdentityApi();

/** Objetivo de pass rate por evaluador, de las score configs del experimento (ADR-060). Si no se pueden leer, se usa el valor por defecto. */
const targets = useAsync(async (signal) => {
  const configs = await identityApi.listScoreConfigs(props.experimentId, false, signal).catch(() => []);
  const byName: Record<string, number> = {};
  for (const c of configs) if (c.targetPassRate !== null) byName[c.name] = c.targetPassRate;
  return byName as EvaluatorTargets;
});
void targets.run();

const runs = useAsync((signal) => api.listRuns(signal));
void runs.run();

const datasetId = ref<string | null>(null);
const view = ref<"trend" | "run" | "compare">(props.compareIds ? "compare" : "trend");
const runId = ref<string | null>(null);

const ALL_DATASETS = "__all__";
const datasetOptions = computed(() => {
  const seen = new Map<string, string>();
  for (const r of runs.data.value?.items ?? []) seen.set(r.datasetId, r.datasetName);
  return [{ label: t("offlineEvalPanel.all_datasets"), value: ALL_DATASETS }, ...[...seen.entries()].map(([value, label]) => ({ label, value }))];
});
const datasetSelection = computed({
  get: () => datasetId.value ?? ALL_DATASETS,
  set: (v: string) => (datasetId.value = v === ALL_DATASETS ? null : v),
});

/** Tendencia: respeta el rango de la página. Run/Compare: todas las runs completadas, para poder elegir una antigua como baseline. */
/** Un run lanzado con `repeats=N` cuenta como un solo run (la media de sus ejecuciones, ADR-097). */
const grouped = computed(() => groupRuns(runs.data.value?.items ?? []));
const inRange = computed(() => selectOfflineRuns(grouped.value, props.range, datasetId.value));
const allCompleted = computed(() => selectOfflineRuns(grouped.value, { from: new Date(0).toISOString(), to: new Date(8.64e15).toISOString() }, datasetId.value));

const seedIds = ref<[string, string] | null>(props.compareIds ?? null);
function openCompare(ids: [string, string]) {
  seedIds.value = ids;
  view.value = "compare";
}

function openRun(run: RunListItemDto) {
  runId.value = run.id;
  view.value = "run";
}
</script>

<template>
  <div class="offline">
    <header class="head">
      <div class="titles">
        <h2>{{ t("offlineEvalPanel.offline_evaluations") }}</h2>
        <p class="sub">{{ t("offlineEvalPanel.results_of") + " " }}<code>run_experiment</code>{{ " " + t("offlineEvalPanel.against_memtrace_datasets_only_completed") }}</p>
      </div>
      <div class="filters">
        <FormField :label="t('offlineEvalPanel.dataset')">
          <Select v-model="datasetSelection" :options="datasetOptions" />
        </FormField>
      </div>
    </header>

    <Button variant="link" v-if="view !== 'trend'" class="back" @click="view = 'trend'">{{ t("offlineEvalPanel.all_runs") }}</Button>

    <ErrorBanner v-if="runs.error.value" :error="runs.error.value" @retry="runs.run()" />
    <LoadingState v-else-if="runs.loading.value && !runs.data.value" size="lg" />
    <EmptyState v-else-if="!allCompleted.length" icon="science" :title="t('offlineEvalPanel.no_offline_evaluation_runs')">{{ t("offlineEvalPanel.no_completed_runs_yet_run") + " " }}<code>run_experiment</code>{{ " " + t("offlineEvalPanel.against_a_memtrace_dataset_to_see") }}</EmptyState>

    <template v-else>
      <OfflineTrendView v-if="view === 'trend'"   :runs="inRange" :targets="targets.data.value ?? undefined" @open-run="openRun" @compare="openCompare" />
      <OfflineRunView v-else-if="view === 'run'" :runs="allCompleted" :run-id="runId" @update:run-id="runId = $event" />
      <OfflineCompareView v-else :runs="allCompleted" :initial-ids="seedIds" />
    </template>
  </div>
</template>

<style scoped>
.offline { display: flex; flex-direction: column; flex-shrink: 0; min-width: 0; gap: 18px; font-family: var(--mt-sans); background: var(--mt-card); border: 1px solid var(--mt-line); border-radius: var(--mt-radius-lg); padding: 20px 22px; }
.head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.titles h2 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
.sub { margin: 4px 0 0; color: var(--mt-muted); font-size: 13px; max-width: 680px; }
.sub code { font-family: var(--mt-mono); font-size: 12px; background: var(--mt-soft); padding: 1px 5px; border-radius: var(--mt-radius-sm); }
.filters { min-width: min(220px, 100%); }

.field-label { color: var(--mt-muted); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
.back { align-self: flex-start; }

</style>
