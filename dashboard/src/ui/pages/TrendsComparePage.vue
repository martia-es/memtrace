<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { selectOfflineRuns } from "../offline-eval-chart-option";
import { groupRuns } from "../run-groups";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import ErrorBanner from "../components/ErrorBanner.vue";
import LoadingState from "../components/LoadingState.vue";
import OfflineCompareView from "../components/OfflineCompareView.vue";
import PageHeader from "../components/PageHeader.vue";
import { t } from "../i18n";

/**
 * Evaluations › Quality trends › Compare runs: comparación de dos runs (baseline y candidata). Antes era un modo dentro de
 * Trends; `?compare=<baseline>,<candidate>` llega desde la lista de Runs («Compare runs») y desde «Needs attention».
 */
const route = useRoute();
const experimentId = computed(() => route.params.experimentId as string);
const api = useTraceApi();
const runs = useAsync((signal) => api.listRuns(signal));
void runs.run();

/** Todas las runs completadas, para poder elegir una antigua como baseline. */
const completed = computed(() => selectOfflineRuns(groupRuns(runs.data.value?.items ?? []), { from: new Date(0).toISOString(), to: new Date(8.64e15).toISOString() }, null));
const compareIds = computed<[string, string] | null>(() => {
  const [a, b] = String(route.query.compare ?? "").split(",");
  return a && b ? [a, b] : null;
});
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: 'Evaluations' }, { label: 'Trends', to: { name: 'trends', params: { experimentId } } }, { label: 'Compare' }]" :title="t('trendsComparePage.compare_runs')" />
    <ErrorBanner v-if="runs.error.value" :error="runs.error.value" @retry="runs.run()" />
    <LoadingState v-else-if="runs.loading.value && !runs.data.value" size="lg" />
    <OfflineCompareView v-else :runs="completed" :initial-ids="compareIds" />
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
</style>
