<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { CommitDatasetChangesBody } from "@contract";
import { useQuasar } from "quasar";
import Button from "./Button.vue";
import DataTable from "./DataTable.vue";
import ErrorBanner from "./ErrorBanner.vue";
import FormField from "./FormField.vue";
import Modal from "./Modal.vue";
import Pill from "./Pill.vue";
import Radio from "./Radio.vue";
import Select from "./Select.vue";
import TextInput from "./TextInput.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import { findDuplicates, guessColumns, itemsFromGrid, itemsFromJsonl, parseClipboardGrid, detectCsvDelimiter, toCellText, xlsxCellText, type DuplicateMatch } from "../dataset-draft";
import { t, tp } from "../i18n";

/**
 * Importa un .csv, .jsonl o .xlsx a un dataset nuevo o a uno que ya existe (pizarra 151). Antes de guardar se ve la vista
 * previa con los duplicados marcados: los idénticos y los casi iguales (ver `findDuplicates`) se omiten salvo que se conserven.
 * Todo ocurre en el navegador; solo se envía el resultado, como UNA versión (`POST .../changes`).
 */
const props = defineProps<{ file: File; datasetId?: string }>();
const emit = defineEmits<{ close: []; done: [datasetId: string] }>();

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5000;
const PREVIEW_ROWS = 100;

type Item = NonNullable<CommitDatasetChangesBody["add"]>[number];
const api = useTraceApi();
const $q = useQuasar();

const format = computed<"csv" | "jsonl" | "xlsx" | null>(() => {
  const name = props.file.name.toLowerCase();
  if (/\.(csv|tsv|txt)$/.test(name)) return "csv";
  if (/\.(jsonl|ndjson)$/.test(name)) return "jsonl";
  if (/\.xlsx$/.test(name)) return "xlsx";
  return null;
});

// ---- leer el fichero ----
const loading = ref(true);
const loadError = ref<string | null>(null);
const grid = ref<string[][]>([]);
const sheets = ref<{ name: string; rows: string[][] }[]>([]);
const sheetName = ref<string | null>(null);
const jsonl = ref<{ add: Item[]; skipped: number } | null>(null);

async function load() {
  loading.value = true;
  loadError.value = null;
  try {
    if (!format.value) throw new Error(t("importItems.unsupported_format", { name: props.file.name }));
    if (props.file.size > MAX_BYTES) throw new Error(t("importItems.file_too_big"));
    if (format.value === "xlsx") {
      // la librería solo se descarga al elegir un .xlsx
      const { default: readXlsx } = await import("read-excel-file/browser");
      const result = (await readXlsx(props.file)) as { sheet: string; data: unknown[][] }[];
      sheets.value = result.map((s) => ({ name: s.sheet, rows: s.data.map((row) => row.map(xlsxCellText)) }));
      sheetName.value = sheets.value[0]?.name ?? null;
    } else {
      const text = await props.file.text();
      if (format.value === "jsonl") jsonl.value = itemsFromJsonl(text);
      else grid.value = parseClipboardGrid(text.replace(/^\uFEFF/, "").replace(/\r?\n$/, ""), detectCsvDelimiter(text));
    }
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
}
void load();

const activeGrid = computed(() => (format.value === "xlsx" ? (sheets.value.find((s) => s.name === sheetName.value)?.rows ?? []) : grid.value));
const sheetOptions = computed(() => sheets.value.map((s) => ({ label: s.name, value: s.name })));

// ---- columnas (csv y xlsx) ----
const columns = computed(() => guessColumns(activeGrid.value));
const inputCol = ref<number | null>(null);
const expectedCol = ref<number | null>(null);
watch(
  activeGrid,
  () => {
    inputCol.value = columns.value.input;
    expectedCol.value = columns.value.expected;
  },
  { immediate: true },
);
const columnOptions = computed(() => {
  const width = Math.max(0, ...activeGrid.value.slice(0, 20).map((r) => r.length));
  return Array.from({ length: width }, (_, i) => ({ value: i, label: columns.value.hasHeader && columns.value.headers[i] ? columns.value.headers[i]! : t("importItems.column_n", { n: i + 1 }) }));
});
const expectedOptions = computed(() => [{ value: -1, label: t("importItems.no_expected_output") }, ...columnOptions.value]);

const parsed = computed<{ add: Item[]; skipped: number }>(() => {
  if (format.value === "jsonl") return jsonl.value ?? { add: [], skipped: 0 };
  if (!activeGrid.value.length) return { add: [], skipped: 0 };
  return itemsFromGrid(activeGrid.value, { ...columns.value, input: inputCol.value ?? 0, expected: expectedCol.value ?? -1 });
});
const tooManyRows = computed(() => parsed.value.add.length > MAX_ROWS);
const items = computed(() => (tooManyRows.value ? parsed.value.add.slice(0, MAX_ROWS) : parsed.value.add));

// ---- destino ----
const mode = ref<"new" | "existing">(props.datasetId ? "existing" : "new");
const newName = ref(props.file.name.replace(/\.[^.]+$/, ""));
const targetId = ref<string | null>(props.datasetId ?? null);
const datasets = useAsync((signal) => api.listDatasets(signal));
void datasets.run();
const datasetList = computed(() => datasets.data.value?.items ?? []);
const datasetOptions = computed(() => datasetList.value.map((d) => ({ label: d.name, value: d.id })));
const target = computed(() => datasetList.value.find((d) => d.id === targetId.value) ?? null);

const existing = useAsync((signal) => api.listDatasetItems(targetId.value!, signal));
watch(
  [mode, targetId],
  () => {
    if (mode.value === "existing" && targetId.value) void existing.run();
  },
  { immediate: true },
);
const existingInputs = computed(() => (mode.value === "existing" ? (existing.data.value?.items ?? []).map((i) => i.input) : []));
const existingReady = computed(() => mode.value === "new" || (!!targetId.value && !existing.loading.value && !existing.error.value && !!existing.data.value));

// ---- duplicados ----
const duplicates = computed<(DuplicateMatch | null)[]>(() => findDuplicates(items.value.map((i) => i.input), existingInputs.value));
const keepDuplicates = ref(false);
const duplicateCount = computed(() => duplicates.value.filter(Boolean).length);
const exactCount = computed(() => duplicates.value.filter((d) => d?.kind === "exact").length);
const nearCount = computed(() => duplicateCount.value - exactCount.value);
const toImport = computed(() => items.value.filter((_, i) => keepDuplicates.value || !duplicates.value[i]));

const nextVersion = computed(() => (target.value ? `v${target.value.latestVersionMajor}.${target.value.latestVersionMinor} → v${target.value.latestVersionMajor + 1}.0` : ""));
const canImport = computed(() => !loading.value && !loadError.value && toImport.value.length > 0 && existingReady.value && (mode.value === "new" ? newName.value.trim() !== "" : !!targetId.value));

function rowStatus(i: number) {
  const d = duplicates.value[i];
  if (!d) return { label: t("importItems.status_new"), tone: "ok" as const, note: "" };
  const where = d.source === "dataset" ? t("importItems.same_as_dataset_item", { n: d.index + 1 }) : t("importItems.same_as_file_row", { n: d.index + 1 });
  return d.kind === "exact"
    ? { label: t("importItems.status_identical"), tone: "error" as const, note: where }
    : { label: t("importItems.status_near"), tone: "warn" as const, note: `${Math.round(d.score * 100)} % · ${where}` };
}
const preview = computed(() => items.value.slice(0, PREVIEW_ROWS));

// ---- importar ----
const saving = ref(false);
async function save() {
  if (!canImport.value) return;
  saving.value = true;
  try {
    let id = targetId.value;
    if (mode.value === "new") id = (await api.createDataset(newName.value.trim())).id;
    await api.commitDatasetChanges(id!, { add: toImport.value });
    $q.notify({ message: t("importItems.imported", { items: tp("importItems.items", toImport.value.length) }), color: "positive", timeout: 3500 });
    emit("done", id!);
  } catch (error) {
    $q.notify({ message: `${t("importItems.could_not_import")}: ${error instanceof Error ? error.message : String(error)}`, color: "negative", timeout: 4000 });
  } finally {
    saving.value = false;
  }
}

const cell = (value: unknown) => toCellText(value);
</script>

<template>
  <Modal :title="t('importItems.title')" wide @close="emit('close')">
    <p v-if="loading" class="muted" data-testid="import-loading">{{ t("importItems.reading", { name: file.name }) }}</p>
    <ErrorBanner v-else-if="loadError" :error="new Error(loadError)" />
    <div v-else class="import" data-testid="import-body">
      <section class="side">
        <div class="group">
          <span class="eyebrow">{{ t("importItems.where") }}</span>
          <Radio v-model="mode" value="new" data-testid="mode-new">{{ t("importItems.new_dataset") }}</Radio>
          <TextInput v-if="mode === 'new'" v-model="newName" :aria-label="t('importItems.new_dataset_name')" data-testid="new-name" />
          <Radio v-model="mode" value="existing" data-testid="mode-existing">{{ t("importItems.existing_dataset") }}</Radio>
          <template v-if="mode === 'existing'">
            <Select v-model="targetId" :options="datasetOptions" :placeholder="t('importItems.choose_a_dataset')" data-testid="target-select" />
            <small v-if="target" class="muted mono">{{ nextVersion }}</small>
            <ErrorBanner v-if="existing.error.value" :error="existing.error.value" @retry="existing.run()" />
          </template>
        </div>
        <div v-if="format !== 'jsonl'" class="group">
          <span class="eyebrow">{{ t("importItems.file") }}</span>
          <FormField v-if="format === 'xlsx' && sheets.length > 1" :label="t('importItems.sheet')">
            <Select v-model="sheetName" :options="sheetOptions" data-testid="sheet-select" />
          </FormField>
          <FormField :label="t('importItems.input_column')">
            <Select v-model="inputCol" :options="columnOptions" data-testid="input-col" />
          </FormField>
          <FormField :label="t('importItems.expected_column')">
            <Select v-model="expectedCol" :options="expectedOptions" data-testid="expected-col" />
          </FormField>
        </div>
      </section>

      <section class="main">
        <div v-if="duplicateCount > 0" class="alert" role="status" data-testid="duplicates-alert">
          <div class="alert-text">
            <strong>{{ tp("importItems.duplicates_found", duplicateCount, { total: items.length }) }}</strong>
            <span>{{ t("importItems.duplicates_hint", { exact: exactCount, near: nearCount }) }}</span>
          </div>
          <Button variant="secondary" size="sm" data-testid="toggle-duplicates" @click="keepDuplicates = !keepDuplicates">
            {{ keepDuplicates ? t("importItems.skip_duplicates", { count: duplicateCount }) : t("importItems.keep_duplicates") }}
          </Button>
        </div>
        <p v-if="items.length === 0" class="muted" data-testid="no-rows">{{ t("importItems.no_rows") }}</p>
        <DataTable v-else class="preview" sticky nowrap>
          <thead>
            <tr>
              <th>#</th>
              <th>{{ t("importItems.input") }}</th>
              <th>{{ t("importItems.expected_output") }}</th>
              <th>{{ t("importItems.status") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, i) in preview" :key="i" :class="{ dup: duplicates[i] && !keepDuplicates }" :data-status="duplicates[i]?.kind ?? 'new'">
              <td class="mono muted">{{ i + 1 }}</td>
              <td class="cell">{{ cell(item.input) }}</td>
              <td class="cell muted">{{ cell(item.expectedOutput) }}</td>
              <td>
                <Pill :tone="rowStatus(i).tone">{{ rowStatus(i).label }}</Pill>
                <small v-if="rowStatus(i).note" class="muted note">{{ rowStatus(i).note }}</small>
              </td>
            </tr>
          </tbody>
        </DataTable>
        <small v-if="items.length > PREVIEW_ROWS" class="muted">{{ t("importItems.preview_limit", { shown: PREVIEW_ROWS, total: items.length }) }}</small>
        <small v-if="tooManyRows" class="warn" data-testid="too-many">{{ t("importItems.too_many_rows", { max: MAX_ROWS }) }}</small>
        <small v-if="parsed.skipped > 0" class="muted">{{ tp("importItems.rows_without_input", parsed.skipped) }}</small>
        <small class="muted">{{ t("importItems.nothing_saved_yet") }}</small>
      </section>
    </div>

    <template #footer>
      <span class="muted summary" data-testid="import-summary">{{ t("importItems.summary", { added: toImport.length, skipped: items.length - toImport.length }) }}</span>
      <Button variant="secondary" @click="emit('close')">{{ t("importItems.cancel") }}</Button>
      <Button variant="primary" :disabled="!canImport" :loading="saving" data-testid="import-save" @click="save">{{ tp("importItems.import_n", toImport.length) }}</Button>
    </template>
  </Modal>
</template>

<style scoped>
.import { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 18px; min-height: 360px; }
.side { display: flex; flex-direction: column; gap: 16px; padding-right: 16px; border-right: 1px solid var(--mt-line); }
.group { display: flex; flex-direction: column; gap: 8px; }
.eyebrow { font-size: var(--mt-fs-sm); font-weight: 700; letter-spacing: 0.06em; color: var(--mt-muted); text-transform: uppercase; }
.main { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.alert { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: var(--mt-radius-lg); border: 1px solid var(--mt-line); background: var(--mt-card, #fff); }
.alert-text { flex: 1; display: flex; flex-direction: column; gap: 2px; font-size: var(--mt-fs-md); }
.preview { max-height: 380px; }
.cell { max-width: 260px; overflow: hidden; text-overflow: ellipsis; }
tr.dup td { opacity: 0.7; }
.note { display: block; }
.muted { color: var(--mt-muted); font-size: var(--mt-fs-md); font-weight: 400; margin: 0; }
.mono { font-family: var(--mt-mono, monospace); }
.warn { color: var(--mt-warn-ink, var(--mt-ink)); font-size: var(--mt-fs-md); }
.summary { margin-right: auto; }
</style>
