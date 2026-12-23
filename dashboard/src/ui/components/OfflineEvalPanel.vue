<script setup lang="ts">
import type { RunListItemDto } from "@contract";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import type { RangeParams } from "@/application/trace-api";
import { formatDateTime } from "@/domain/format";
import { offlineRunLabel, selectOfflineRuns, type ComparisonReference, type EvaluatorTargets } from "../offline-eval-chart-option";
import { groupRuns } from "../run-groups";
import { useAsync } from "../composables/useAsync";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import { usePermissions } from "../composables/usePermissions";
import EvaluatorTargetModal from "./EvaluatorTargetModal.vue";
import EmptyState from "./EmptyState.vue";
import ErrorBanner from "./ErrorBanner.vue";
import Select from "./Select.vue";
import OfflineTrendView from "./OfflineTrendView.vue";
import FormField from "./FormField.vue";
import LoadingState from "./LoadingState.vue";
import { t, tp } from "../i18n";

/**
 * Evaluations › Quality trends: siempre la tendencia. Abrir una run lleva a su página (`dataset-run`) y comparar,
 * a `trends-compare`; ya no hay modos dentro de esta tarjeta.
 */
const props = defineProps<{ experimentId: string; range: RangeParams }>();
const api = useTraceApi();
const identityApi = useIdentityApi();
const router = useRouter();

/** Objetivo de pass rate propio de cada evaluador (ADR-108). Si no se pueden leer, se usa el valor por defecto. */
const targets = useAsync(async (signal) => {
  const rows = await identityApi.listEvaluatorTargets(props.experimentId, signal).catch(() => []);
  const byName: Record<string, number> = {};
  for (const r of rows) byName[r.evaluatorName] = r.targetPassRate;
  return byName as EvaluatorTargets;
});
void targets.run();

const { can } = usePermissions();
const editingTarget = ref<string | null>(null);

const runs = useAsync((signal) => api.listRuns(signal));
void runs.run();

const datasetId = ref<string | null>(null);
const ALL_DATASETS = "__all__";
const datasetOptions = computed(() => {
  const seen = new Map<string, string>();
  for (const r of runs.data.value?.items ?? []) seen.set(r.datasetId, r.datasetName);
  return [{ label: t("offlineEvalPanel.all_datasets"), value: ALL_DATASETS }, ...[...seen.entries()].map(([value, label]) => ({ label, value }))];
});
const datasetSelection = computed({
  get: () => datasetId.value ?? ALL_DATASETS,
  set: (v: string) => {
    datasetId.value = v === ALL_DATASETS ? null : v;
    referenceChoice.value = PREVIOUS;
  },
});

/** Un run lanzado con `repeats=N` cuenta como un solo run (la media de sus ejecuciones, ADR-097). */
const grouped = computed(() => groupRuns(runs.data.value?.items ?? []));
const inRange = computed(() => selectOfflineRuns(grouped.value, props.range, datasetId.value));
const allCompleted = computed(() => selectOfflineRuns(grouped.value, { from: new Date(0).toISOString(), to: new Date(8.64e15).toISOString() }, datasetId.value));
const latest = computed(() => inRange.value[inRange.value.length - 1] ?? null);

// «Comparar con»: por defecto la run anterior; también la media del resto de runs del rango o una run concreta.
const PREVIOUS = "previous";
const AVERAGE = "average";
const referenceChoice = ref<string>(PREVIOUS);
const referenceOptions = computed(() => [
  { label: t("offlineEvalPanel.compare_previous"), value: PREVIOUS },
  { label: t("offlineEvalPanel.compare_average"), value: AVERAGE },
  ...[...inRange.value].slice(0, -1).reverse().map((r) => ({ label: `${offlineRunLabel(r)} · ${formatDateTime(r.createdAt)}`, value: `run:${r.id}` })),
]);
const reference = computed<ComparisonReference>(() => {
  if (referenceChoice.value === AVERAGE) return { kind: "average" };
  if (referenceChoice.value.startsWith("run:")) return { kind: "run", id: referenceChoice.value.slice(4) };
  return { kind: "previous" };
});
const referenceLabel = computed(() => {
  if (reference.value.kind === "average") return t("offlineEvalPanel.reference_average");
  if (reference.value.kind === "run") {
    const id = reference.value.id;
    const run = inRange.value.find((r) => r.id === id);
    return run ? run.name : t("offlineEvalPanel.reference_previous");
  }
  return t("offlineEvalPanel.reference_previous");
});

function openRun(run: RunListItemDto) {
  void router.push({ name: "dataset-run", params: { datasetId: run.datasetId, runId: run.id } });
}
function openCompare(ids: [string, string]) {
  void router.push({ name: "trends-compare", params: { experimentId: props.experimentId }, query: { compare: ids.join(",") } });
}
</script>

<template>
  <div class="offline">
    <header class="head">
      <div class="filters">
        <FormField :label="t('offlineEvalPanel.dataset')" class="filter">
          <Select v-model="datasetSelection" :options="datasetOptions" />
        </FormField>
        <FormField :label="t('offlineEvalPanel.compare_with')" class="filter wide">
          <Select v-model="referenceChoice" :options="referenceOptions" data-testid="trend-reference" />
        </FormField>
      </div>
      <p v-if="latest" class="context" data-testid="trend-context">
        {{ tp("offlineEvalPanel.runs_in_range", inRange.length) + " · " + t("offlineEvalPanel.latest_run") + " " }}<strong>{{ offlineRunLabel(latest) }}</strong>{{ " · " + formatDateTime(latest.createdAt) }}
      </p>
    </header>
    <ErrorBanner v-if="runs.error.value" :error="runs.error.value" @retry="runs.run()" />
    <LoadingState v-else-if="runs.loading.value && !runs.data.value" size="lg" />
    <EmptyState v-else-if="!allCompleted.length" icon="science" :title="t('offlineEvalPanel.no_offline_evaluation_runs')">{{ t("offlineEvalPanel.no_completed_runs_yet_run") + " " }}<code>run_experiment</code>{{ " " + t("offlineEvalPanel.against_a_memtrace_dataset_to_see") }}</EmptyState>
    <OfflineTrendView v-else :runs="inRange" :targets="targets.data.value ?? undefined" :reference="reference" :reference-label="referenceLabel" :can-edit-target="can('evaluator:manage')" @open-run="openRun" @compare="openCompare" @edit-target="editingTarget = $event" />
    <EvaluatorTargetModal v-if="editingTarget" :experiment-id="experimentId" :evaluator-name="editingTarget" :current="targets.data.value?.[editingTarget] ?? null" @close="editingTarget = null" @saved="targets.run()" />
  </div>
</template>

<style scoped>
.offline { display: flex; flex-direction: column; flex-shrink: 0; min-width: 0; gap: 16px; font-family: var(--mt-sans); }
.head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.filters { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
.filter { min-width: min(220px, 100%); }
.filter.wide { min-width: min(300px, 100%); }
.context { margin: 0; color: var(--mt-muted); font-size: var(--mt-fs-md); }
.context strong { color: var(--mt-ink); }
</style>
