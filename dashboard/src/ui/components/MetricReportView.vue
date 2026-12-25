<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import type { CustomMetricDefinitionDto, CustomMetricPointDto } from "@contract";
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { GridItem, GridLayout } from "grid-layout-plus";
import EmptyState from "./EmptyState.vue";
import ErrorBanner from "./ErrorBanner.vue";
import { presentResult } from "../custom-metric-chart-option";
import { NO_NAMES, buildNames, previousRange, singleNumber, type NameCatalog } from "@/domain/custom-chart-vocabulary";
import { GRID_GAP, ROW_HEIGHT, addBlock, allBlocks, editableCopy, isBlank, moveBlock, newSection, newTab, shift, showsTabBar, type ReportBlock, type ReportLayout, type ReportSection } from "@/domain/report-layout";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import type { MetricReportDto, SavedCustomMetricDto } from "@/application/identity-api";
import type { RangeParams } from "@/application/trace-api";
import Button from "./Button.vue";
import Card from "./Card.vue";
import CustomChartsPanel from "./CustomChartsPanel.vue";
import SegmentedControl from "./SegmentedControl.vue";
import SideDrawer from "./SideDrawer.vue";
import LoadingState from "./LoadingState.vue";
import Modal from "./Modal.vue";
import ReportAddBlock from "./ReportAddBlock.vue";
import ReportBlockCard from "./ReportBlockCard.vue";
import TabBar from "./TabBar.vue";
import { t } from "../i18n";

const props = defineProps<{ experimentId: string; reportId: string; range: RangeParams }>();
const emit = defineEmits<{ renamed: [name: string]; deleted: [] }>();

type GridBlock = ReportBlock & { i: string };

const identityApi = useIdentityApi();
const api = useTraceApi();
const route = useRoute();
const router = useRouter();

const report = ref<MetricReportDto | null>(null);
const loading = ref(false);
const loadError = ref<Error | null>(null);
/** Copia de trabajo del layout: el grid la modifica y «Cancelar» la descarta. */
const layout = ref<ReportLayout>({ tabs: [] });

function syncLayoutFromReport() {
  if (report.value) layout.value = editableCopy(report.value.layout);
}

async function loadReport() {
  loading.value = true;
  loadError.value = null;
  editMode.value = false;
  try {
    report.value = await identityApi.getMetricReport(props.experimentId, props.reportId);
    syncLayoutFromReport();
    // Un informe recién creado está vacío: entra directo en edición (feedback de usuario, ADR-035).
    if (isBlank(layout.value)) await enterEdit();
  } catch (err) {
    loadError.value = err instanceof Error ? err : new Error(t("metricReportView.could_not_load_the_report"));
  } finally {
    loading.value = false;
  }
}
type ChartResult = { points: CustomMetricPointDto[]; timeseries: { bucketStart: string; points: CustomMetricPointDto[] }[] };
const results = reactive<Record<string, ChartResult | null>>({});

// nombres de negocio del catálogo (ADR-078): el informe habla igual que el builder
const names = ref<NameCatalog>(NO_NAMES);
async function loadNames() {
  try {
    names.value = buildNames(await identityApi.listChartCatalog(props.experimentId));
  } catch {
    names.value = NO_NAMES;
  }
}

/** Lo que acompaña a una cifra: su evolución en el periodo y el valor del periodo anterior. */
const trends = reactive<Record<string, { previous: number; values: number[] } | null>>({});
async function loadTrendFor(id: string, definition: CustomMetricDefinitionDto) {
  const total = { ...definition, groupByAttribute: null };
  try {
    const [line, previous] = await Promise.all([
      api.queryCustomMetric({ ...total, chartType: "line" }, props.range),
      api.queryCustomMetric(total, previousRange(props.range)),
    ]);
    trends[id] = { previous: singleNumber(definition.metric, previous.points), values: line.timeseries.map((b) => singleNumber(definition.metric, b.points)) };
  } catch {
    trends[id] = null;
  }
}

async function loadResultFor(id: string, definition: CustomMetricDefinitionDto) {
  // un tablero carga sus propias tarjetas
  if (definition.chartType === "board") {
    results[id] = { points: [], timeseries: [] };
    return;
  }
  if (definition.chartType === "number") void loadTrendFor(id, definition);
  try {
    results[id] = presentResult(await api.queryCustomMetric(definition, props.range), definition, names.value);
  } catch {
    results[id] = null;
  }
}

async function loadAllResults() {
  if (!report.value) return;
  await loadNames();
  await Promise.all(report.value.charts.map((c) => loadResultFor(c.customMetricId, c.definition)));
}
watch([report, () => props.range], loadAllResults);


// ---- pestañas: la elegida vive en la URL (?tab=) ----
const activeTab = computed(() => layout.value.tabs.find((tab) => tab.id === route.query.tab) ?? layout.value.tabs[0]);
const tabIndex = computed(() => layout.value.tabs.indexOf(activeTab.value!));
const tabLabel = (title: string, index: number) => title || t("metricReportView.tab_n", { n: index + 1 });
const tabItems = computed(() => layout.value.tabs.map((tab, i) => ({ id: tab.id, label: tabLabel(tab.title, i) })));
function selectTab(id: string) {
  void router.replace({ query: { ...route.query, tab: id } });
}

// ---- modo edición: pestañas, secciones y bloques (ADR-107) ----
const editMode = ref(false);
const availableCharts = ref<SavedCustomMetricDto[]>([]);
const savingLayout = ref(false);
const saveError = ref<Error | null>(null);
/** La sección desde cuyo «+ Add block» se abrió el menú: ahí cae el bloque. */
const target = ref<ReportSection>();
/** Pestaña que se está renombrando: el campo ocupa su sitio; Enter o salir guardan, Esc deja el nombre anterior. */
const renamingTab = ref<string>();
const tabDraft = ref("");
const tabInput = ref<{ $el: HTMLElement }>();
async function startTabRename(id: string) {
  const tab = layout.value.tabs.find((x) => x.id === id);
  if (!editMode.value || !tab) return;
  selectTab(id);
  tabDraft.value = tab.title || tabLabel("", layout.value.tabs.indexOf(tab));
  renamingTab.value = id;
  await nextTick();
  tabInput.value?.$el.querySelector("input")?.select();
}
function endTabRename(save: boolean) {
  const tab = layout.value.tabs.find((x) => x.id === renamingTab.value);
  renamingTab.value = undefined;
  if (!tab || !save) return;
  const name = tabDraft.value.trim();
  // dejar el nombre automático («Tab 1») es no ponerle nombre
  tab.title = name === tabLabel("", layout.value.tabs.indexOf(tab)) ? "" : name;
}
const picking = ref<"chart" | "kpi" | null>(null);
/** En el diálogo de bloque: elegir una gráfica guardada o crear una nueva sin salir del informe. */
const pickMode = ref<"saved" | "new">("new");
const pickModes = computed(() => [
  { value: "new", label: t("metricReportView.create_new"), testid: "pick-new" },
  { value: "saved", label: t("metricReportView.saved"), testid: "pick-saved" },
]);

async function enterEdit() {
  editMode.value = true;
  saveError.value = null;
  availableCharts.value = await identityApi.listCustomMetrics(props.experimentId);
}

function cancelEdit() {
  editMode.value = false;
  syncLayoutFromReport();
}

const chartById = computed(() => {
  const map = new Map<string, { name: string; definition: CustomMetricDefinitionDto }>();
  for (const c of report.value?.charts ?? []) map.set(c.customMetricId, { name: c.name, definition: c.definition });
  for (const m of availableCharts.value) if (!map.has(m.id)) map.set(m.id, { name: m.name, definition: m.definition });
  return map;
});

const allSections = computed(() =>
  layout.value.tabs.flatMap((tab, i) =>
    tab.sections.map((section, j) => {
      const name = section.title || t("metricReportView.section_n", { n: j + 1 });
      return { value: section.id, label: layout.value.tabs.length > 1 ? `${tabLabel(tab.title, i)} › ${name}` : name };
    }),
  ),
);
const drawerTitle = computed(() =>
  t(picking.value === "kpi" ? "metricReportView.add_kpi_to" : "metricReportView.add_chart_to", { name: allSections.value.find((o) => o.value === target.value?.id)?.label ?? "" }),
);
const pickable = computed(() => availableCharts.value.filter((m) => picking.value !== "kpi" || m.definition.chartType === "number"));

function addSection() {
  activeTab.value!.sections.push(newSection(t("metricReportView.new_section")));
}

function add(section: ReportSection, kind: "chart" | "kpi" | "text") {
  target.value = section;
  if (kind === "text") addBlock(section, "text", { markdown: "" });
  else {
    picking.value = kind;
    pickMode.value = "new";
  }
}

function pickCreated(metric: SavedCustomMetricDto) {
  availableCharts.value = [...availableCharts.value, metric];
  pick(metric);
}

function pick(metric: SavedCustomMetricDto) {
  if (target.value) addBlock(target.value, picking.value!, { customMetricId: metric.id });
  picking.value = null;
  if (!(metric.id in results)) void loadResultFor(metric.id, metric.definition);
}

// borrar una gráfica guardada la quita de todos los informes (el servidor la poda al leer): aquí también del borrador
const chartToDelete = ref<SavedCustomMetricDto | null>(null);
const deletingChart = ref(false);
const deleteChartError = ref<Error | null>(null);
function askDeleteChart(metric: SavedCustomMetricDto) {
  deleteChartError.value = null;
  chartToDelete.value = metric;
}
async function confirmDeleteChart() {
  const id = chartToDelete.value!.id;
  deletingChart.value = true;
  try {
    await identityApi.deleteCustomMetric(props.experimentId, id);
    for (const section of layout.value.tabs.flatMap((tab) => tab.sections)) section.blocks = section.blocks.filter((b) => b.customMetricId !== id);
    availableCharts.value = availableCharts.value.filter((m) => m.id !== id);
    if (report.value) report.value.charts = report.value.charts.filter((c) => c.customMetricId !== id);
    chartToDelete.value = null;
  } catch (err) {
    deleteChartError.value = err instanceof Error ? err : new Error(t("metricReportView.could_not_delete_the_chart"));
  } finally {
    deletingChart.value = false;
  }
}

function removeBlock(section: ReportSection, blockId: string) {
  section.blocks = section.blocks.filter((b) => b.id !== blockId);
}

function removeSection(index: number) {
  const sections = activeTab.value!.sections;
  sections.splice(index, 1);
  if (!sections.length) sections.push(newSection(null));
}

function addTab() {
  const tab = newTab("");
  layout.value.tabs.push(tab);
  selectTab(tab.id);
}

function removeTab() {
  layout.value.tabs.splice(tabIndex.value, 1);
  selectTab(layout.value.tabs[0]!.id);
}

async function saveLayout() {
  savingLayout.value = true;
  saveError.value = null;
  try {
    report.value = await identityApi.setMetricReportLayout(props.experimentId, props.reportId, layout.value);
    syncLayoutFromReport();
    editMode.value = false;
  } catch (err) {
    saveError.value = err instanceof Error ? err : new Error(String(err));
  } finally {
    savingLayout.value = false;
  }
}

// declarado al final: `loadReport` usa el estado de edición
watch(() => props.reportId, loadReport, { immediate: true });
// ---- renombrar / borrar el informe ----
const renaming = ref(false);
const renameValue = ref("");
async function saveRename() {
  if (!renameValue.value.trim() || !report.value) return;
  report.value = await identityApi.renameMetricReport(props.experimentId, props.reportId, renameValue.value.trim());
  renaming.value = false;
  emit("renamed", report.value.name);
}

const confirmingDelete = ref(false);
const deleting = ref(false);
const deleteError = ref<Error | null>(null);
async function confirmDelete() {
  deleting.value = true;
  deleteError.value = null;
  try {
    await identityApi.deleteMetricReport(props.experimentId, props.reportId);
    confirmingDelete.value = false;
    emit("deleted");
  } catch (err) {
    deleteError.value = err instanceof Error ? err : new Error(String(err));
  } finally {
    deleting.value = false;
  }
}

// ---- enviar por email (ADR-035): instantánea en texto, sin PDF ----
const sendDialogOpen = ref(false);
const sendEmails = ref("");
const sending = ref(false);
const sendError = ref<string | null>(null);
const sendSuccess = ref(false);

function openSendDialog() {
  sendDialogOpen.value = true;
  sendError.value = null;
  sendSuccess.value = false;
}

async function sendEmail() {
  const toEmails = sendEmails.value
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!toEmails.length) return;
  sending.value = true;
  sendError.value = null;
  try {
    await identityApi.sendMetricReportEmail(props.experimentId, props.reportId, toEmails, props.range);
    sendSuccess.value = true;
  } catch (err) {
    sendError.value = err instanceof Error ? err.message : t("metricReportView.could_not_send_the_email");
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <section class="report-view">
    <div class="report-toolbar">
      <div class="report-title">
        <template v-if="renaming">
          <TextInput class="rename-input" v-model="renameValue" @keyup.enter="saveRename" @keyup.escape="renaming = false" />
          <Button variant="primary" size="sm" :disabled="!renameValue.trim()" @click="saveRename">{{ t("metricReportView.save") }}</Button>
          <Button size="sm" @click="renaming = false">{{ t("metricReportView.cancel") }}</Button>
        </template>
        <template v-else>
          <h3>{{ report?.name }}</h3>
          <Button variant="icon" size="sm" v-if="!editMode" :title="t('metricReportView.rename')" :aria-label="t('metricReportView.rename')" @click="renameValue = report?.name ?? ''; renaming = true"><q-icon name="edit" size="16px" /></Button>
        </template>
      </div>

      <div class="report-actions">
        <template v-if="editMode">
          <Button variant="danger" size="sm" @click="confirmingDelete = true">{{ t("metricReportView.delete") }}</Button>
          <Button size="sm" @click="cancelEdit">{{ t("metricReportView.cancel") }}</Button>
          <Button variant="primary" size="sm" :disabled="savingLayout" @click="saveLayout">{{ t("metricReportView.save_layout") }}</Button>
        </template>
        <template v-else>
          <Button size="sm" @click="openSendDialog">{{ t("metricReportView.send_by_email") }}</Button>
          <Button size="sm" @click="enterEdit">{{ t("metricReportView.edit_layout") }}</Button>
          <Button size="sm" class="delete-report" @click="confirmingDelete = true">{{ t("metricReportView.delete") }}</Button>
        </template>
      </div>
    </div>

    <ErrorBanner v-if="saveError" :error="saveError" />
    <ErrorBanner v-if="loadError" :error="loadError" @retry="loadReport" />
    <LoadingState v-else-if="loading && !report" size="lg" />
    <EmptyState v-else-if="report && !editMode && isBlank(layout)" icon="dashboard" :title="t('metricReportView.no_charts_in_this_report_yet')">
      <p class="hint">{{ t("metricReportView.add_charts_you_ve_already_saved") }}</p>
      <Button variant="primary" size="sm" @click="enterEdit">{{ t("metricReportView.edit_layout") }}</Button>
    </EmptyState>

    <template v-else-if="report && activeTab">
      <TabBar v-if="editMode || showsTabBar(layout)" :tabs="tabItems" :model-value="activeTab.id" :editing="renamingTab" @update:model-value="selectTab" @rename="startTabRename">
        <template #editing>
          <TextInput ref="tabInput" v-model="tabDraft" class="tab-name" size="sm" maxlength="100" :aria-label="t('metricReportView.tab_name')" data-testid="tab-name" @enter="endTabRename(true)" @escape="endTabRename(false)" @blur="endTabRename(true)" />
        </template>
        <template #trailing>
          <span v-if="editMode" class="tab-tools">
            <Button variant="icon" size="sm" data-testid="rename-tab" :title="t('metricReportView.rename_tab')" :aria-label="t('metricReportView.rename_tab')" @click="startTabRename(activeTab.id)"><q-icon name="edit" size="16px" /></Button>
            <template v-if="layout.tabs.length > 1">
              <Button variant="icon" size="sm" :disabled="tabIndex === 0" :aria-label="t('metricReportView.move_tab_left')" @click="shift(layout.tabs, tabIndex, -1)"><q-icon name="arrow_back" size="16px" /></Button>
              <Button variant="icon" size="sm" :disabled="tabIndex === layout.tabs.length - 1" :aria-label="t('metricReportView.move_tab_right')" @click="shift(layout.tabs, tabIndex, 1)"><q-icon name="arrow_forward" size="16px" /></Button>
              <Button variant="icon" size="sm" :title="t('metricReportView.delete_tab')" :aria-label="t('metricReportView.delete_tab')" @click="removeTab"><q-icon name="delete" size="16px" /></Button>
            </template>
            <Button variant="link" data-testid="add-tab" @click="addTab">+ {{ t("metricReportView.tab") }}</Button>
          </span>
        </template>
      </TabBar>

      <component :is="editMode ? Card : 'section'" v-for="(section, index) in activeTab.sections" :key="section.id" v-bind="editMode ? { as: 'section' } : {}" class="report-section" :class="{ editing: editMode }">
        <div v-if="editMode" class="section-head">
          <TextInput class="title-input" size="sm" maxlength="200" :model-value="section.title ?? ''" :placeholder="t('metricReportView.section_without_title')" :aria-label="t('metricReportView.section_title')" @update:model-value="section.title = String($event) || null" />
          <Button variant="icon" size="sm" :disabled="index === 0" :aria-label="t('metricReportView.move_section_up')" @click="shift(activeTab.sections, index, -1)"><q-icon name="arrow_upward" size="16px" /></Button>
          <Button variant="icon" size="sm" :disabled="index === activeTab.sections.length - 1" :aria-label="t('metricReportView.move_section_down')" @click="shift(activeTab.sections, index, 1)"><q-icon name="arrow_downward" size="16px" /></Button>
          <Button variant="icon" size="sm" :title="t('metricReportView.delete_section')" :aria-label="t('metricReportView.delete_section')" @click="removeSection(index)"><q-icon name="delete" size="16px" /></Button>
        </div>
        <h2 v-else-if="section.title" class="section-title">{{ section.title }}</h2>

        <GridLayout :layout="section.blocks as GridBlock[]" :col-num="12" :row-height="ROW_HEIGHT" :margin="[GRID_GAP, GRID_GAP]" :is-draggable="editMode" :is-resizable="editMode" :vertical-compact="true" :use-css-transforms="true" class="section-grid">
          <GridItem v-for="block in section.blocks" :key="block.id" :i="block.id" :x="block.x" :y="block.y" :w="block.w" :h="block.h" drag-ignore-from="button, textarea, input, a">
            <ReportBlockCard
              :block="block"
              :chart="block.customMetricId ? chartById.get(block.customMetricId) : undefined"
              :result="block.customMetricId ? results[block.customMetricId] : undefined"
              :trend="block.customMetricId ? trends[block.customMetricId] : undefined"
              :edit-mode="editMode"
              :experiment-id="experimentId"
              :range="range"
              :destinations="allSections.filter((o) => o.value !== section.id)"
              @remove="removeBlock(section, block.id)"
              @move="moveBlock(layout, block.id, $event)"
              @update:markdown="block.markdown = $event"
            />
          </GridItem>
        </GridLayout>
        <ReportAddBlock v-if="editMode" @add="add(section, $event)" />
      </component>
      <Button v-if="editMode" variant="link" class="add-section" data-testid="add-section" @click="addSection">+ {{ t("metricReportView.add_section") }}</Button>
    </template>

    <SideDrawer v-if="picking" :title="drawerTitle" @close="picking = null">
      <SegmentedControl class="pick-modes" tabs :options="pickModes" :model-value="pickMode" @update:model-value="pickMode = $event as typeof pickMode" />
      <CustomChartsPanel v-if="pickMode === 'new'" :number-only="picking === 'kpi'" :experiment-id="experimentId" :range="range" @created="pickCreated" />
      <p v-else-if="!pickable.length" class="hint">{{ t(picking === "kpi" ? "metricReportView.no_number_charts" : "metricReportView.you_don_t_have_any_saved") }}</p>
      <div v-else class="pick-list">
        <div v-for="m in pickable" :key="m.id" class="pick-row">
          <Button class="pick-name" @click="pick(m)">{{ m.name }}</Button>
          <Button variant="icon" size="sm" :data-testid="`delete-chart-${m.id}`" :title="t('metricReportView.delete_chart_name', { name: m.name })" :aria-label="t('metricReportView.delete_chart_name', { name: m.name })" @click="askDeleteChart(m)"><q-icon name="delete_outline" size="16px" /></Button>
        </div>
      </div>
    </SideDrawer>

    <Modal v-if="chartToDelete" :title="t('metricReportView.delete_chart')" @close="chartToDelete = null">
      <p>{{ t("metricReportView.delete_chart_warning", { name: chartToDelete.name }) }}</p>
      <ErrorBanner v-if="deleteChartError" :error="deleteChartError" />
      <template #footer>
        <Button @click="chartToDelete = null">{{ t("metricReportView.cancel") }}</Button>
        <Button variant="danger" :loading="deletingChart" data-testid="confirm-delete-chart" @click="confirmDeleteChart">{{ t("metricReportView.delete") }}</Button>
      </template>
    </Modal>

    <Modal v-if="confirmingDelete" :title="t('metricReportView.delete_report')" @close="confirmingDelete = false">
      <p>{{ t("metricReportView.delete_report_name_its_saved_charts", { name: report?.name ?? '' }) }}</p>
      <ErrorBanner v-if="deleteError" :error="deleteError" />
      <template #footer>
        <Button @click="confirmingDelete = false">{{ t("metricReportView.cancel") }}</Button>
        <Button variant="danger" :loading="deleting" data-testid="confirm-delete" @click="confirmDelete">{{ t("metricReportView.delete") }}</Button>
      </template>
    </Modal>

    <Modal v-if="sendDialogOpen" :title="t('metricReportView.send_name_by_email', { name: report?.name ?? '' })" @close="sendDialogOpen = false">
      <p class="hint">{{ t("metricReportView.sends_the_report_as_you_see_it") }}</p>
      <TextInput v-model="sendEmails" :placeholder="t('metricReportView.emails_separated_by_comma')" :aria-label="t('metricReportView.emails')" />
      <p v-if="sendError" class="error-text">{{ sendError }}</p>
      <p v-if="sendSuccess" class="success-text">{{ t("metricReportView.sent") }}</p>
      <template #footer>
        <Button @click="sendDialogOpen = false">{{ t("metricReportView.close") }}</Button>
        <Button variant="primary" :loading="sending" :disabled="!sendEmails.trim()" @click="sendEmail">{{ t("metricReportView.send") }}</Button>
      </template>
    </Modal>
  </section>
</template>

<style scoped>
.delete-report { color: var(--mt-err-ink); }
.report-view { display: flex; flex-direction: column; gap: 12px; }
.report-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.report-title, .tab-tools, .section-head, .report-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.report-title h3 { margin: 0; font-size: var(--mt-fs-kpi); font-weight: 800; line-height: 1.25; color: var(--mt-ink); letter-spacing: -0.02em; }
.rename-input { width: min(240px, 100%); }
.title-input { flex: 1; max-width: 420px; }
.tab-name { width: min(200px, 100%); }
/* el título de sección se lee como título y solo parece un campo al pasar por él o editarlo */
.title-input :deep(input) { font-size: var(--mt-fs-md); font-weight: 700; border-color: transparent; background: transparent; }
.title-input :deep(input:hover), .title-input :deep(input:focus) { border-color: var(--mt-line); background: var(--mt-card); }
.section-head .title-input { margin-right: auto; }
.report-section.editing { gap: 10px; }
.add-section { align-self: center; }
.report-section { display: flex; flex-direction: column; gap: 4px; }
.section-title { margin: 16px 0 4px; padding-bottom: 8px; border-bottom: 1px solid var(--mt-line); font-size: var(--mt-fs-xl); font-weight: 800; line-height: 1.3; letter-spacing: -0.01em; color: var(--mt-ink); }
/* el grid añade su margen alrededor: se compensa para alinear los bloques con los títulos */
.section-grid { margin: 0 -12px; }
.pick-modes { align-self: flex-start; margin-bottom: 12px; }
.pick-list { display: flex; flex-direction: column; gap: 8px; }
.pick-row { display: flex; align-items: center; gap: 8px; }
.pick-name { flex: 1; }
.hint { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
</style>
