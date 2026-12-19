<script setup lang="ts">
import { TAB_ICONS } from "../tab-icons";
import TextInput from "@/ui/components/TextInput.vue";
import type { DatasetRunSummaryDto, DatasetVersionDto, ScoreAggregateDto } from "@contract";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useQuasar } from "quasar";
import { formatDateTime } from "@/domain/format";
import { aggregateTone, aggregatePillTone, aggregateValueLabel } from "@/domain/evaluation";
import DatasetVersionDiffModal from "../components/DatasetVersionDiffModal.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import DatasetItemsEditor from "../components/DatasetItemsEditor.vue";
import OfflineRunSteps from "../components/OfflineRunSteps.vue";
import RunOfflineModal from "../components/RunOfflineModal.vue";
import PageHeader from "../components/PageHeader.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "../components/Button.vue";
import ImportItemsModal from "../components/ImportItemsModal.vue";
import Pill from "../components/Pill.vue";
import Pagination from "../components/Pagination.vue";
import DataTable from "../components/DataTable.vue";
import LoadingState from "../components/LoadingState.vue";
import Card from "../components/Card.vue";
import TabBar from "../components/TabBar.vue";
import TabPanel from "../components/TabPanel.vue";
import { t, tp } from "../i18n";

const PAGE_SIZE = 20;

const api = useTraceApi();
const route = useRoute();
const router = useRouter();
const $q = useQuasar();
const datasetId = computed(() => route.params.datasetId as string);
const experimentId = computed(() => route.params.experimentId as string);

// genera el script y el .env para correr este dataset en local o en CI (ver docs-site/library/evaluation.md)
const runOfflineOpen = ref(false);

const dataset = useAsync((signal) => api.getDataset(datasetId.value, signal));
void dataset.run();

function notifyError(action: string, error: unknown) {
  const detail = error instanceof Error ? error.message : t("datasetDetailPage.unknown_error");
  $q.notify({ message: `${action}: ${detail}`, color: "negative", timeout: 4000 });
}

const DETAIL_TABS = [{ id: "items", get label() { return t("datasetDetailPage.items"); }, icon: TAB_ICONS.list }, { id: "versions", get label() { return t("datasetDetailPage.versions"); }, icon: TAB_ICONS.history }, { id: "runs", get label() { return t("datasetDetailPage.runs"); }, icon: TAB_ICONS.play }];
const activeTab = ref<"items" | "versions" | "runs">("items");

// ---- versions (ADR-032): historial puramente informativo, nunca se crean a mano ----
const versions = useAsync((signal) => api.listDatasetVersions(datasetId.value, signal));
void versions.run();
const latestVersion = computed(() => versions.data.value?.items[0] ?? null);

// cada add/edit/delete de item crea su propia versión sola en el servidor: aquí solo refrescamos
// items + historial de versiones + el dataset (para la cabecera) después de cada mutación.
async function afterItemMutation() {
  await Promise.all([items.run(), versions.run(), dataset.run()]);
}

// qué cambió exactamente en una versión del historial: incluye los tombstones de items borrados
// ahí (quién, cuándo) — la respuesta directa a "¿cómo sé que se borró un item?" (ADR-032 follow-up).
// versión abierta en el modal de detalle/comparación (ADR-033)
const inspectedVersion = ref<DatasetVersionDto | null>(null);

// ---- items (siempre la última versión) ----
const items = useAsync((signal) => api.listDatasetItems(datasetId.value, signal));
void items.run();

// ---- runs ----
const runs = useAsync((signal) => api.listDatasetRuns(datasetId.value, signal));
void runs.run();

const runSearch = ref("");
const runPage = ref(1);
watch(runSearch, () => (runPage.value = 1));

const runMetricNames = computed(() => {
  const names = new Set<string>();
  for (const r of runs.data.value?.items ?? []) for (const a of r.aggregates) names.add(a.name);
  return [...names].sort();
});

const filteredRuns = computed(() => {
  const all = runs.data.value?.items ?? [];
  const q = runSearch.value.trim().toLowerCase();
  return !q ? all : all.filter((r) => r.name.toLowerCase().includes(q));
});
const runPageCount = computed(() => Math.max(1, Math.ceil(filteredRuns.value.length / PAGE_SIZE)));
const pagedRuns = computed(() => filteredRuns.value.slice((runPage.value - 1) * PAGE_SIZE, runPage.value * PAGE_SIZE));

function runMetricCell(r: DatasetRunSummaryDto, metric: string): ScoreAggregateDto | null {
  return r.aggregates.find((a) => a.name === metric) ?? null;
}

function openRun(runId: string) {
  router.push({ name: "dataset-run", params: { datasetId: datasetId.value, runId } });
}

// ---- importar un .csv, .jsonl o .xlsx a este dataset (pizarra 151) ----
const importInput = ref<HTMLInputElement | null>(null);
const importFile = ref<File | null>(null);
function onPickImport(event: Event) {
  const input = event.target as HTMLInputElement;
  importFile.value = input.files?.[0] ?? null;
  input.value = "";
}
async function afterImport() {
  importFile.value = null;
  await afterItemMutation();
}
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.datasets'), to: { name: 'datasets' } }, { label: dataset.data.value?.name ?? datasetId }]" icon="science" :title="dataset.data.value?.name ?? datasetId">
      <input ref="importInput" type="file" accept=".csv,.tsv,.txt,.jsonl,.ndjson,.xlsx,text/csv" class="file-input" :aria-label="t('datasetsPage.choose_a_file')" @change="onPickImport" />
      <Button variant="secondary" data-testid="import-items" @click="importInput?.click()">{{ t("datasetsPage.import_items") }}</Button>
      <Button variant="icon" data-testid="run-offline" :aria-label="t('datasetDetailPage.get_the_script_to_run_this')" :title="t('datasetDetailPage.get_the_script_to_run_this')" @click="runOfflineOpen = true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" /></svg>
      </Button>
    </PageHeader>
    <ImportItemsModal v-if="importFile" :file="importFile" :dataset-id="datasetId" @close="importFile = null" @done="afterImport" />
    <RunOfflineModal
      v-if="runOfflineOpen"
      :experiment-id="experimentId"
      :dataset-id="datasetId"
      :dataset-name="dataset.data.value?.name ?? datasetId"
      :versions="versions.data.value?.items ?? []"
      @close="runOfflineOpen = false"
    />

    <ErrorBanner v-if="dataset.error.value" :error="dataset.error.value" @retry="dataset.run()" />
    <template v-else>
      <TabBar :tabs="DETAIL_TABS" :model-value="activeTab" @update:model-value="activeTab = $event as typeof activeTab" />

      <div class="tab-panels">
        <!-- Items -->
        <TabPanel :active="activeTab === 'items'" class="tab-panel">
          <p class="hint muted">{{ t("datasetDetailPage.current_version_v_version_edit_directly", { version: `${latestVersion?.major ?? 1}.${latestVersion?.minor ?? 0}` }) }} <b>{{ t("datasetDetailPage.a_single_version") }}</b>.</p>
          <ErrorBanner v-if="items.error.value" :error="items.error.value" @retry="items.run()" />
          <LoadingState v-else-if="items.loading.value && !items.data.value" size="lg" />
          <DatasetItemsEditor v-else :dataset-id="datasetId" :items="items.data.value?.items ?? []" :version="latestVersion" @published="afterItemMutation" />
        </TabPanel>

        <!-- Versions: historial de solo lectura, generado automáticamente (ADR-032) -->
        <TabPanel :active="activeTab === 'versions'" class="tab-panel">
          <p class="hint muted">{{ t("datasetDetailPage.every_time_you_publish_changes_in") }}</p>
          <ErrorBanner v-if="versions.error.value" :error="versions.error.value" @retry="versions.run()" />
          <LoadingState v-else-if="versions.loading.value && !versions.data.value" size="lg" />
          <Card padding="none" block v-else class="table-card">
            <DataTable class="items" sticky nowrap>
              <thead>
                <tr>
                  <th>{{ t("datasetDetailPage.version") }}</th>
                  <th>{{ t("datasetDetailPage.change") }}</th>
                  <th>{{ t("datasetDetailPage.diff") }}</th>
                  <th class="num">{{ t("datasetDetailPage.items") }}</th>
                  <th>{{ t("datasetDetailPage.by") }}</th>
                  <th>{{ t("datasetDetailPage.when") }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="v in versions.data.value?.items ?? []" :key="v.id">
                  <td class="name">v{{ v.major }}.{{ v.minor }}</td>
                  <td class="muted">{{ v.note ?? "–" }}</td>
                  <td class="mono diff-counts">
                    <span v-if="v.addedCount + v.modifiedCount + v.removedCount === 0" class="muted">–</span>
                    <template v-else>
                      <span v-if="v.addedCount" class="added">+{{ v.addedCount }}</span>
                      <span v-if="v.modifiedCount" class="modified">~{{ v.modifiedCount }}</span>
                      <span v-if="v.removedCount" class="removed">−{{ v.removedCount }}</span>
                    </template>
                  </td>
                  <td class="num mono">{{ v.itemCount }}</td>
                  <td class="muted">{{ v.createdByEmail }}</td>
                  <td class="muted mono">{{ formatDateTime(v.createdAt) }}</td>
                  <td class="info-cell">
                    <Button variant="icon" size="sm" class="info-btn" :aria-label="t('datasetDetailPage.details_of_v_version', { version: `${v.major}.${v.minor}` })" @click="inspectedVersion = v">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
                    </Button>
                  </td>
                </tr>
              </tbody>
            </DataTable>
          </Card>
          <DatasetVersionDiffModal
            v-if="inspectedVersion"
            :dataset-id="datasetId"
            :version="inspectedVersion"
            :versions="versions.data.value?.items ?? []"
            @close="inspectedVersion = null"
          />
        </TabPanel>

        <!-- Runs -->
        <TabPanel :active="activeTab === 'runs'" class="tab-panel">
          <TextInput type="search" v-model="runSearch" :placeholder="t('datasetDetailPage.filter_by_run_name')" class="search" />
          <ErrorBanner v-if="runs.error.value" :error="runs.error.value" @retry="runs.run()" />
          <LoadingState v-else-if="runs.loading.value && !runs.data.value" size="lg" />
          <OfflineRunSteps v-else-if="(runs.data.value?.items.length ?? 0) === 0" :dataset-id="datasetId" @open="runOfflineOpen = true" />
          <EmptyState v-else-if="pagedRuns.length === 0" icon="search_off" :title="t('datasetDetailPage.no_matches')">{{ t("datasetDetailPage.try_a_different_search") }}</EmptyState>
          <Card padding="none" block v-else class="table-card">
            <DataTable class="items" sticky nowrap>
              <thead>
                <tr>
                  <th>{{ t("datasetDetailPage.run") }}</th>
                  <th class="num">{{ t("datasetDetailPage.version") }}</th>
                  <th v-for="m in runMetricNames" :key="m" class="num">{{ m }}</th>
                  <th class="num">{{ t("datasetDetailPage.items") }}</th>
                  <th>{{ t("datasetDetailPage.created") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in pagedRuns" :key="r.id" class="run-row" tabindex="0" @click="openRun(r.id)" @keydown.enter="openRun(r.id)">
                  <td class="name">{{ r.name }}</td>
                  <td class="num mono">v{{ r.versionMajor }}.{{ r.versionMinor }} <Pill tone="warn" v-if="r.status === 'running'" :title="t('datasetDetailPage.still_receiving_results_or_the_process')">{{ t("datasetDetailPage.running") }}</Pill></td>
                  <td v-for="m in runMetricNames" :key="m" class="num">
                    <Pill v-if="runMetricCell(r, m)" :tone="aggregatePillTone(aggregateTone(runMetricCell(r, m)!))">
                      {{ aggregateValueLabel(runMetricCell(r, m)!) }}
                    </Pill>
                    <span v-else class="muted">–</span>
                  </td>
                  <td class="num mono">{{ r.itemCount }}</td>
                  <td class="muted mono">{{ formatDateTime(r.createdAt) }}</td>
                </tr>
              </tbody>
            </DataTable>
          </Card>
          <Pagination v-if="pagedRuns.length > 0" v-model:page="runPage" :page-count="runPageCount">{{ tp("runsPage.count", filteredRuns.length) }}</Pagination>
        </TabPanel>
      </div>
    </template>

  </div>
</template>

<style scoped>
.file-input {
  display: none;
}
.page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 24px 20px;
  background: var(--mt-bg);
}
.muted {
  color: var(--mt-muted);
}
.tabs {
  flex-shrink: 0;
}
.tab-panels {
  flex: 1;
  min-height: 0;
  background: transparent;
}
.tab-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 0;
}
.search {
  width: 260px;
}
.table-card {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0;
}

.cell {
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.num {
  text-align: right;
}
.name {
  font-weight: 600;
}
.run-row {
  cursor: pointer;
}
.run-row:hover,
.run-row:focus-visible {
  background: var(--mt-soft-2);
  outline: none;
}
.run-row.selected {
  background: var(--mt-soft);
}
.diff-counts {
  display: flex;
  gap: 8px;
}
.diff-counts .added {
  color: var(--mt-ok-ink);
}
.diff-counts .modified {
  color: var(--mt-warn-ink);
}
.diff-counts .removed {
  color: var(--mt-err-ink);
}
.info-cell {
  width: 40px;
  text-align: right;
}


.row-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}


/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .search { width: 100%; }
}
</style>
