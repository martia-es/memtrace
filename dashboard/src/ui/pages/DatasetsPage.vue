<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import type { DatasetCategoryDto, DatasetDto, DatasetFolderDto } from "@contract";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { useQuasar } from "quasar";
import { formatDateTime } from "@/domain/format";
import ImportItemsModal from "../components/ImportItemsModal.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import Modal from "../components/Modal.vue";
import PageHeader from "../components/PageHeader.vue";
import SegmentedControl from "../components/SegmentedControl.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "../components/Button.vue";
import DataTable from "../components/DataTable.vue";
import LoadingState from "../components/LoadingState.vue";
import Card from "../components/Card.vue";
import Pill from "../components/Pill.vue";
import Select from "../components/Select.vue";
import { t, tp } from "../i18n";

const api = useTraceApi();
const router = useRouter();
const $q = useQuasar();

const datasets = useAsync((signal) => api.listDatasets(signal));
void datasets.run();
const folders = useAsync((signal) => api.listDatasetFolders(signal));
void folders.run();
const refresh = () => Promise.all([datasets.run(), folders.run()]);

// vista (ficheros o lista): una preferencia de la persona, no un dato; si el navegador no deja guardarla, se usa la de por defecto
const VIEW_KEY = "mt.datasets.view";
type View = "grid" | "list";
function loadView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}
const view = ref<View>(loadView());
function setView(next: unknown) {
  view.value = next === "list" ? "list" : "grid";
  try {
    localStorage.setItem(VIEW_KEY, view.value);
  } catch {
    /* sin almacenamiento: la vista vale solo para esta sesión */
  }
}
const VIEW_OPTIONS = [
  { value: "grid", get label() { return t("datasetsPage.files"); } },
  { value: "list", get label() { return t("datasetsPage.list"); } },
];

// categorías: conjunto cerrado del servidor; el color solo ayuda a escanear, la etiqueta siempre va escrita
const CATEGORIES: DatasetCategoryDto[] = ["functional", "security", "regression", "other"];
const CATEGORY_TONE: Record<DatasetCategoryDto, "info" | "highlight" | "neutral"> = { functional: "info", security: "highlight", regression: "neutral", other: "neutral" };
const categoryLabel = (c: DatasetCategoryDto | null) => (c ? t(`datasetsPage.category_${c}`) : t("datasetsPage.category_none"));
const categoryOptions = () => [{ value: "none", label: t("datasetsPage.category_none") }, ...CATEGORIES.map((c) => ({ value: c as string, label: categoryLabel(c) }))];
const toCategory = (v: string): DatasetCategoryDto | null => ((CATEGORIES as string[]).includes(v) ? (v as DatasetCategoryDto) : null);

// filtro por categoría (all | none | una categoría); solo se ofrecen las que tienen datasets
const categoryFilter = ref<string>("all");
const categoryFilterOptions = computed(() => {
  const items = datasets.data.value?.items ?? [];
  const count = (c: string) => (c === "all" ? items.length : items.filter((d) => (d.category ?? "none") === c).length);
  const all = [
    { value: "all", label: t("datasetsPage.category_all") },
    ...CATEGORIES.map((c) => ({ value: c as string, label: categoryLabel(c) })),
    { value: "none", label: t("datasetsPage.category_none") },
  ];
  return all.filter((o) => o.value === "all" || count(o.value) > 0).map((o) => ({ value: o.value, label: `${o.label} · ${count(o.value)}` }));
});

// carpeta: all | none (sin carpeta) | id de una carpeta
const folderFilter = ref<string>("all");
const folderList = computed(() => folders.data.value?.items ?? []);
const unfiledCount = computed(() => (datasets.data.value?.items ?? []).filter((d) => !d.folderId).length);
const folderName = (id: string | null) => folderList.value.find((f) => f.id === id)?.name ?? null;

const search = ref("");
// el más recientemente editado primero, como en un explorador de ficheros
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  const all = [...(datasets.data.value?.items ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const inFolder = folderFilter.value === "all" ? all : all.filter((d) => (folderFilter.value === "none" ? !d.folderId : d.folderId === folderFilter.value));
  const byCategory = categoryFilter.value === "all" ? inFolder : inFolder.filter((d) => (d.category ?? "none") === categoryFilter.value);
  return !q ? byCategory : byCategory.filter((d) => d.name.toLowerCase().includes(q));
});

function openDataset(datasetId: string) {
  router.push({ name: "dataset", params: { datasetId } });
}

function notifyError(action: string, error: unknown) {
  const detail = error instanceof Error ? error.message : t("datasetsPage.unknown_error");
  $q.notify({ message: `${action}: ${detail}`, color: "negative", timeout: 4000 });
}

const plural = (n: number, key: "versions" | "runs" | "items" | "rows") => tp(`datasetsPage.${key}`, n);
const versionLabel = (d: DatasetDto) => `v${d.latestVersionMajor}.${d.latestVersionMinor}`;
const meta = (d: DatasetDto) => `${plural(d.itemCount, "items")} · ${plural(d.runCount, "runs")}`;

/** Miniatura de hoja de cálculo: 5 filas × 2 columnas, con algunas celdas rellenas según las filas que tenga de verdad. */
function thumbCells(d: DatasetDto): boolean[] {
  return Array.from({ length: 10 }, (_, i) => Math.floor(i / 2) < Math.min(5, d.itemCount));
}

// ---- create dataset ----
const showCreateModal = ref(false);
const newDatasetName = ref("");
const newDatasetCategory = ref("none");
const creating = ref(false);
async function createDataset() {
  if (!newDatasetName.value.trim()) return;
  creating.value = true;
  try {
    const dataset = await api.createDataset(newDatasetName.value.trim(), toCategory(newDatasetCategory.value));
    newDatasetName.value = "";
    newDatasetCategory.value = "none";
    showCreateModal.value = false;
    await refresh();
    router.push({ name: "dataset", params: { datasetId: dataset.id } });
  } catch (error) {
    notifyError(t("datasetsPage.could_not_create_dataset"), error);
  } finally {
    creating.value = false;
  }
}

// ---- importar un .csv, .jsonl o .xlsx (vista previa y duplicados en ImportItemsModal) ----
const dragging = ref(false);
const importing = ref<File | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

function importFile(file: File) {
  importing.value = file;
}

async function onImported(datasetId: string) {
  importing.value = null;
  await refresh();
  openDataset(datasetId);
}

function onDrop(event: DragEvent) {
  dragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) void importFile(file);
}
function onPick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void importFile(file);
}

// ---- cambiar categoría ----
const toCategorize = ref<DatasetDto | null>(null);
const categoryDraft = ref("none");
const savingCategory = ref(false);
function openCategorize(d: DatasetDto) {
  toCategorize.value = d;
  categoryDraft.value = d.category ?? "none";
}
async function saveCategory() {
  if (!toCategorize.value) return;
  savingCategory.value = true;
  try {
    await api.setDatasetCategory(toCategorize.value.id, toCategory(categoryDraft.value));
    toCategorize.value = null;
    await refresh();
  } catch (error) {
    notifyError(t("datasetsPage.could_not_set_category"), error);
  } finally {
    savingCategory.value = false;
  }
}

// ---- renombrar y mover un dataset ----
const toRename = ref<DatasetDto | null>(null);
const renameDraft = ref("");
const renaming = ref(false);
function openRename(d: DatasetDto) {
  toRename.value = d;
  renameDraft.value = d.name;
}
async function saveRename() {
  if (!toRename.value || !renameDraft.value.trim()) return;
  renaming.value = true;
  try {
    await api.updateDataset(toRename.value.id, { name: renameDraft.value.trim() });
    toRename.value = null;
    await refresh();
  } catch (error) {
    notifyError(t("datasetsPage.could_not_rename_dataset"), error);
  } finally {
    renaming.value = false;
  }
}

const toMove = ref<DatasetDto | null>(null);
const moveDraft = ref("none");
const moving = ref(false);
const folderOptions = () => [{ value: "none", label: t("datasetsPage.no_folder") }, ...folderList.value.map((f) => ({ value: f.id, label: f.name }))];
function openMove(d: DatasetDto) {
  toMove.value = d;
  moveDraft.value = d.folderId ?? "none";
}
async function saveMove() {
  if (!toMove.value) return;
  moving.value = true;
  try {
    await api.updateDataset(toMove.value.id, { folderId: moveDraft.value === "none" ? null : moveDraft.value });
    toMove.value = null;
    await refresh();
  } catch (error) {
    notifyError(t("datasetsPage.could_not_move_dataset"), error);
  } finally {
    moving.value = false;
  }
}

async function duplicate(d: DatasetDto) {
  try {
    const copy = await api.duplicateDataset(d.id);
    await refresh();
    $q.notify({ message: t("datasetsPage.duplicated_as", { name: copy.name }), color: "positive", timeout: 3000 });
  } catch (error) {
    notifyError(t("datasetsPage.could_not_duplicate_dataset"), error);
  }
}

// ---- carpetas ----
const folderEdit = ref<{ folder: DatasetFolderDto | null } | null>(null);
const folderDraft = ref("");
const savingFolder = ref(false);
function openFolderEdit(folder: DatasetFolderDto | null) {
  folderEdit.value = { folder };
  folderDraft.value = folder?.name ?? "";
}
async function saveFolder() {
  if (!folderEdit.value || !folderDraft.value.trim()) return;
  savingFolder.value = true;
  const name = folderDraft.value.trim();
  const existing = folderEdit.value.folder;
  try {
    if (existing) await api.renameDatasetFolder(existing.id, name);
    else folderFilter.value = (await api.createDatasetFolder(name)).id;
    folderEdit.value = null;
    await refresh();
  } catch (error) {
    notifyError(t(existing ? "datasetsPage.could_not_rename_folder" : "datasetsPage.could_not_create_folder"), error);
  } finally {
    savingFolder.value = false;
  }
}
const folderToDelete = ref<DatasetFolderDto | null>(null);
const deletingFolder = ref(false);
async function confirmDeleteFolder() {
  if (!folderToDelete.value) return;
  deletingFolder.value = true;
  try {
    await api.deleteDatasetFolder(folderToDelete.value.id);
    if (folderFilter.value === folderToDelete.value.id) folderFilter.value = "all";
    folderToDelete.value = null;
    await refresh();
  } catch (error) {
    notifyError(t("datasetsPage.could_not_delete_folder"), error);
  } finally {
    deletingFolder.value = false;
  }
}
const selectedFolder = computed(() => folderList.value.find((f) => f.id === folderFilter.value) ?? null);

// ---- borrar ----
const toDelete = ref<DatasetDto | null>(null);
const deleting = ref(false);
async function confirmDelete() {
  if (!toDelete.value) return;
  deleting.value = true;
  try {
    await api.deleteDataset(toDelete.value.id);
    toDelete.value = null;
    await refresh();
  } catch (error) {
    notifyError(t("datasetsPage.could_not_delete_dataset"), error);
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <div
    class="page"
    :class="{ dragging }"
    @dragenter.prevent="dragging = true"
    @dragover.prevent="dragging = true"
    @dragleave.self.prevent="dragging = false"
    @drop.prevent="onDrop"
  >
    <PageHeader :crumbs="[{ label: 'Evaluations' }, { label: 'Datasets' }]" icon="M4 6a2 2 0 0 1 2-2h3l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" :title="t('datasetsPage.datasets')">
      <Button variant="primary" @click="showCreateModal = true" class="mt-new">{{ t("datasetsPage.new_dataset") }}</Button>
    </PageHeader>

    <!-- la barra superior solo lleva la acción principal: buscar y cambiar la vista no deben comerse la miga de pan -->
    <div class="toolbar">
      <TextInput type="search" v-model="search" :placeholder="t('datasetsPage.filter_by_name')" class="search" />
      <SegmentedControl :options="VIEW_OPTIONS" :model-value="view" size="sm" :aria-label="t('datasetsPage.view')" @update:model-value="setView" />
      <SegmentedControl v-if="categoryFilterOptions.length > 2" class="cat-filter" :options="categoryFilterOptions" v-model="categoryFilter" size="sm" :aria-label="t('datasetsPage.category')" />
    </div>

    <div v-if="datasets.data.value" class="folders" role="group" :aria-label="t('datasetsPage.folders')" data-testid="folder-strip">
      <button type="button" class="folder" :class="{ on: folderFilter === 'all' }" data-testid="folder-all" @click="folderFilter = 'all'">{{ t("datasetsPage.all_folders") }} · {{ datasets.data.value.items.length }}</button>
      <button v-for="f in folderList" :key="f.id" type="button" class="folder" :class="{ on: folderFilter === f.id }" :data-testid="`folder-${f.name}`" @click="folderFilter = f.id">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 6a2 2 0 0 1 2-2h3l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></svg>
        {{ f.name }} · {{ f.datasetCount }}
      </button>
      <button v-if="folderList.length > 0 && unfiledCount > 0" type="button" class="folder" :class="{ on: folderFilter === 'none' }" data-testid="folder-none" @click="folderFilter = 'none'">{{ t("datasetsPage.no_folder") }} · {{ unfiledCount }}</button>
      <template v-if="selectedFolder">
        <Button variant="icon" size="sm" :aria-label="t('datasetsPage.rename_folder', { name: selectedFolder.name })" :title="t('datasetsPage.rename_folder', { name: selectedFolder.name })" data-testid="folder-rename" @click="openFolderEdit(selectedFolder)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
        </Button>
        <Button variant="icon" size="sm" :aria-label="t('datasetsPage.delete_folder', { name: selectedFolder.name })" :title="t('datasetsPage.delete_folder', { name: selectedFolder.name })" data-testid="folder-delete" @click="folderToDelete = selectedFolder">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6" /></svg>
        </Button>
      </template>
      <Button variant="secondary" size="sm" data-testid="folder-new" @click="openFolderEdit(null)">{{ t("datasetsPage.new_folder") }}</Button>
    </div>

    <input ref="fileInput" type="file" accept=".csv,.tsv,.txt,.jsonl,.ndjson,.xlsx,text/csv" class="file-input" :aria-label="t('datasetsPage.choose_a_file')" @change="onPick" />

    <ErrorBanner v-if="datasets.error.value" :error="datasets.error.value" @retry="datasets.run()" />
    <LoadingState v-else-if="datasets.loading.value && !datasets.data.value" size="lg" />
    <EmptyState variant="page" v-else-if="(datasets.data.value?.items.length ?? 0) === 0" icon="science" :title="t('datasetsPage.no_datasets_yet')">
      {{ t("datasetsPage.create_one_with_new_dataset_drop") + " " }}<code>{{ t("datasetsPage.csv") }}</code>{{ " " + t("datasetsPage.here_or_upload_one_from") + " " }}<code>memtrace.evaluation.run_experiment(data="…")</code>.
    </EmptyState>
    <EmptyState v-else-if="filtered.length === 0" icon="search_off" :title="t('datasetsPage.no_matches')">{{ t("datasetsPage.try_a_different_search") }}</EmptyState>

    <!-- ficheros -->
    <div v-else-if="view === 'grid'" class="files" data-testid="datasets-grid">
      <div v-for="d in filtered" :key="d.id" class="file" :data-testid="`dataset-file-${d.name}`">
        <button type="button" class="file-open" :aria-label="t('datasetsPage.open_name', { name: d.name })" @click="openDataset(d.id)">
          <span class="thumb" aria-hidden="true">
            <span class="sheet">
              <span class="sheet-head"></span>
              <span v-for="(filled, i) in thumbCells(d)" :key="i" class="sheet-cell" :class="{ filled }"></span>
            </span>
          </span>
          <span class="file-body">
            <span class="file-title">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></svg>
              <span class="file-name">{{ d.name }}</span>
              <span class="version mono">{{ versionLabel(d) }}</span>
            </span>
            <Pill v-if="d.category" :tone="CATEGORY_TONE[d.category]" class="cat-pill" :data-testid="`dataset-category-${d.name}`">{{ categoryLabel(d.category) }}</Pill>
            <span v-if="folderName(d.folderId)" class="file-meta muted">{{ folderName(d.folderId) }}</span>
            <span class="file-meta muted">{{ meta(d) }}</span>
            <span class="file-meta muted">{{ t("datasetsPage.edited_when", { when: formatDateTime(d.updatedAt) }) }}</span>
          </span>
        </button>
        <div class="file-actions">
          <Button variant="icon" size="sm" class="file-rename" :aria-label="t('datasetsPage.rename_name', { name: d.name })" :title="t('datasetsPage.rename_name', { name: d.name })" @click="openRename(d)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
          </Button>
          <Button variant="icon" size="sm" class="file-duplicate" :aria-label="t('datasetsPage.duplicate_name', { name: d.name })" :title="t('datasetsPage.duplicate_name', { name: d.name })" @click="duplicate(d)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
          </Button>
          <Button variant="icon" size="sm" class="file-move" :aria-label="t('datasetsPage.move_name', { name: d.name })" :title="t('datasetsPage.move_name', { name: d.name })" @click="openMove(d)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6a2 2 0 0 1 2-2h3l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></svg>
          </Button>
          <Button variant="icon" size="sm" class="file-categorize" :aria-label="t('datasetsPage.set_category_for', { name: d.name })" :title="t('datasetsPage.set_category_for', { name: d.name })" @click="openCategorize(d)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.2" /></svg>
          </Button>
          <Button variant="icon" size="sm" class="file-delete" :aria-label="t('datasetsPage.delete_name2', { name: d.name })" :title="t('datasetsPage.delete_name2', { name: d.name })" @click="toDelete = d">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6" /></svg>
          </Button>
        </div>
      </div>

      <button type="button" class="file drop" @click="fileInput?.click()">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
        <strong>{{ t("datasetsPage.drop_a_file_here") }}</strong>
        <span>{{ t("datasetsPage.or_click_to_choose_one_it") }}</span>
      </button>
    </div>

    <!-- lista -->
    <Card padding="none" block v-else class="table-card">
      <DataTable class="datasets" sticky nowrap>
        <thead>
          <tr>
            <th>{{ t("datasetsPage.dataset") }}</th>
            <th>{{ t("datasetsPage.category") }}</th>
            <th class="num">{{ t("datasetsPage.version") }}</th>
            <th class="num">{{ t("datasetsPage.items") }}</th>
            <th class="num">{{ t("datasetsPage.runs") }}</th>
            <th>{{ t("datasetsPage.edited") }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in filtered" :key="d.id" class="dataset-row" tabindex="0" @click="openDataset(d.id)" @keydown.enter="openDataset(d.id)">
            <td class="name">{{ d.name }}</td>
            <td>
              <button type="button" class="cat-cell" :aria-label="t('datasetsPage.set_category_for', { name: d.name })" @click.stop="openCategorize(d)" @keydown.enter.stop>
                <Pill v-if="d.category" :tone="CATEGORY_TONE[d.category]">{{ categoryLabel(d.category) }}</Pill>
                <span v-else class="muted">—</span>
              </button>
            </td>
            <td class="num mono">{{ versionLabel(d) }}</td>
            <td class="num mono">{{ d.itemCount }}</td>
            <td class="num mono">{{ d.runCount }}</td>
            <td class="muted mono">{{ formatDateTime(d.updatedAt) }}</td>
            <td class="num">
              <Button variant="icon" size="sm" :aria-label="t('datasetsPage.delete_name2', { name: d.name })" :title="t('datasetsPage.delete_name2', { name: d.name })" @click.stop="toDelete = d">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6" /></svg>
              </Button>
            </td>
          </tr>
        </tbody>
      </DataTable>
    </Card>

    <p class="hint muted">
      {{ t("datasetsPage.a_dataset_is_a_set_of") + " " }}<strong>{{ t("datasetsPage.version2") }}</strong>{{ " " + t("datasetsPage.see_the_versions_tab_inside_each") }}
    </p>

    <div v-if="dragging" class="drop-overlay" aria-hidden="true">{{ t("datasetsPage.drop_a_file_to_create_a") }}</div>

    <ImportItemsModal v-if="importing" :file="importing" @close="importing = null" @done="onImported" />

    <Modal v-if="showCreateModal" :title="t('datasetsPage.new_dataset2')" @close="showCreateModal = false">
      <form class="modal-form" @submit.prevent="createDataset">
        <TextInput v-model="newDatasetName" :placeholder="t('datasetsPage.dataset_name')" autofocus />
        <Select v-model="newDatasetCategory" :options="categoryOptions()" :aria-label="t('datasetsPage.category')" />
        <Button variant="primary" type="submit" :disabled="creating || !newDatasetName.trim()">{{ t("datasetsPage.create") }}</Button>
      </form>
    </Modal>

    <Modal v-if="toCategorize" :title="t('datasetsPage.category_of', { name: toCategorize.name })" @close="toCategorize = null">
      <div class="modal-form">
        <Select v-model="categoryDraft" :options="categoryOptions()" :aria-label="t('datasetsPage.category')" />
        <Button variant="primary" :disabled="savingCategory" @click="saveCategory">{{ t("datasetsPage.save") }}</Button>
      </div>
    </Modal>

    <Modal v-if="toRename" :title="t('datasetsPage.rename_name', { name: toRename.name })" @close="toRename = null">
      <form class="modal-form" @submit.prevent="saveRename">
        <TextInput v-model="renameDraft" :placeholder="t('datasetsPage.dataset_name')" :aria-label="t('datasetsPage.dataset_name')" data-testid="rename-input" autofocus />
        <Button variant="primary" type="submit" :disabled="renaming || !renameDraft.trim()" data-testid="rename-save">{{ t("datasetsPage.save") }}</Button>
      </form>
    </Modal>

    <Modal v-if="toMove" :title="t('datasetsPage.move_name', { name: toMove.name })" @close="toMove = null">
      <div class="modal-form">
        <Select v-model="moveDraft" :options="folderOptions()" :aria-label="t('datasetsPage.folder')" data-testid="move-select" />
        <Button variant="primary" :disabled="moving" data-testid="move-save" @click="saveMove">{{ t("datasetsPage.save") }}</Button>
      </div>
    </Modal>

    <Modal v-if="folderEdit" :title="folderEdit.folder ? t('datasetsPage.rename_folder', { name: folderEdit.folder.name }) : t('datasetsPage.new_folder')" @close="folderEdit = null">
      <form class="modal-form" @submit.prevent="saveFolder">
        <TextInput v-model="folderDraft" :placeholder="t('datasetsPage.folder_name')" :aria-label="t('datasetsPage.folder_name')" data-testid="folder-input" autofocus />
        <Button variant="primary" type="submit" :disabled="savingFolder || !folderDraft.trim()" data-testid="folder-save">{{ folderEdit.folder ? t("datasetsPage.save") : t("datasetsPage.create") }}</Button>
      </form>
    </Modal>

    <Modal v-if="folderToDelete" :title="t('datasetsPage.delete_folder', { name: folderToDelete.name })" @close="folderToDelete = null">
      <div class="modal-form">
        <p class="muted confirm">{{ t("datasetsPage.deleting_a_folder_keeps_its_datasets") }}</p>
        <Button variant="danger" :disabled="deletingFolder" data-testid="folder-delete-confirm" @click="confirmDeleteFolder">{{ t("datasetsPage.delete_folder_button") }}</Button>
      </div>
    </Modal>

    <Modal v-if="toDelete" :title="t('datasetsPage.delete_name', { name: toDelete.name })" @close="toDelete = null">
      <div class="modal-form">
        <p class="muted confirm">
          {{ t("datasetsPage.this_removes_the_dataset_with_its", { versions: plural(toDelete.versionCount, "versions"), runs: plural(toDelete.runCount, "runs") }) }}
        </p>
        <Button variant="danger" :disabled="deleting" @click="confirmDelete">{{ deleting ? t("datasetsPage.deleting") : t("datasetsPage.delete_dataset") }}</Button>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.page {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 24px 20px;
  background: var(--mt-bg);
  overflow: auto;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.search {
  width: min(260px, 100%);
}
.file-input {
  display: none;
}
.hint {
  margin: 0;
  font-size: var(--mt-fs-md);
}
.muted {
  color: var(--mt-muted);
}

/* ---- ficheros ---- */
.files {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 14px;
}
.file {
  position: relative;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  overflow: hidden;
}
.file:hover,
.file:focus-within {
  border-color: var(--mt-accent);
  box-shadow: 0 4px 14px color-mix(in srgb, var(--mt-accent) 16%, transparent);
}
.file-open {
  display: flex;
  flex-direction: column;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.file-open:focus-visible {
  outline: 2px solid var(--mt-accent);
  outline-offset: -2px;
}
.thumb {
  height: 112px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--mt-soft-2);
  border-bottom: 1px solid var(--mt-line-2);
}
.sheet {
  width: 118px;
  height: 76px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1.2fr repeat(5, 1fr);
  background: var(--mt-card);
  border: 1px solid var(--mt-line);
  border-radius: 4px;
  overflow: hidden;
}
.sheet-head {
  grid-column: 1 / 3;
  background: var(--mt-soft);
}
.sheet-cell {
  border-right: 1px solid var(--mt-line-2);
  border-bottom: 1px solid var(--mt-line-2);
}
.sheet-cell.filled {
  background: color-mix(in srgb, var(--mt-accent) 10%, transparent);
}
.file-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px 12px;
  min-width: 0;
}
.file-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--mt-accent);
  min-width: 0;
}
.file-name {
  flex: 1;
  min-width: 0;
  color: var(--mt-ink);
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.version {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--mt-soft);
  font-size: var(--mt-fs-sm);
  color: var(--mt-ink);
}
.file-meta {
  font-size: var(--mt-fs-sm);
}
.file-actions {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  gap: 4px;
  opacity: 0;
}
.file-actions :deep(button) {
  background: var(--mt-card);
  border: 1px solid var(--mt-line);
}
.file:hover .file-actions,
.file:focus-within .file-actions {
  opacity: 1;
}
.folders {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.folder {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  color: var(--mt-text);
  font: inherit;
  font-size: var(--mt-fs-md);
  cursor: pointer;
}
.folder:hover {
  border-color: var(--mt-accent);
}
.folder.on {
  border-color: var(--mt-accent);
  background: color-mix(in srgb, var(--mt-accent) 12%, var(--mt-card));
}
.folder:focus-visible {
  outline: 2px solid var(--mt-accent);
  outline-offset: 1px;
}
.cat-pill {
  align-self: flex-start;
  margin: 2px 0;
}
.cat-filter {
  margin-left: auto;
}
.cat-cell {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}
.file.drop {
  min-height: 190px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 16px;
  border: 1.5px dashed var(--mt-accent);
  background: var(--mt-soft-2);
  color: var(--mt-accent);
  font: inherit;
  font-size: var(--mt-fs-sm);
  text-align: center;
  cursor: pointer;
}
.file.drop strong {
  font-size: var(--mt-fs-md);
}
.file.drop:disabled {
  cursor: progress;
  opacity: 0.7;
}

/* ---- lista ---- */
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
.dataset-row {
  cursor: pointer;
}
.dataset-row:hover,
.dataset-row:focus-visible {
  background: var(--mt-soft-2);
  outline: none;
}

/* ---- arrastrar un .csv ---- */
.drop-overlay {
  position: absolute;
  inset: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px dashed var(--mt-accent);
  border-radius: var(--mt-radius-lg);
  background: color-mix(in srgb, var(--mt-card) 88%, transparent);
  color: var(--mt-accent);
  font-size: var(--mt-fs-read);
  font-weight: 800;
  pointer-events: none;
}

/* ---- modales ---- */
.modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.confirm {
  margin: 0;
}

/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .toolbar { flex-wrap: wrap; } .search { width: 100%; }
}
</style>
