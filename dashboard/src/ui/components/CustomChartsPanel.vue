<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import Select from "./Select.vue";
import type { ChartCatalogEntryDto, CustomMetricDefinitionDto, CustomMetricPointDto } from "@contract";
import type { EChartsCoreOption } from "echarts/core";
import { computed, inject, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useQuasar } from "quasar";
import { routerKey } from "vue-router";
import { customMetricChartOption, presentResult } from "../custom-metric-chart-option";
import EChart from "./EChart.vue";
import ChartCatalogEditor from "./ChartCatalogEditor.vue";
import { usePermissions } from "../composables/usePermissions";
import { isAttributeShown, isMeasure, type AttributeInfo, type Visibility } from "@/domain/attribute-visibility";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import type { SavedCustomMetricDto } from "@/application/identity-api";
import type { RangeParams } from "@/application/trace-api";
import {
  ATTRIBUTE_METRICS,
  METRIC_LABELS,
  SELECTABLE_METRICS,
  isAttributeMetric,
  metricColumnLabel,
  attributeLabel,
  buildNames,
  describeChange,
  describeDefinition,
  findOutlier,
  formatMetricValue,
  numberTemplatesFor,
  previousRange,
  singleNumber,
  stepLabel,
  suggestChartType,
  suggestName,
  templatesFor,
  type ChartTemplate,
} from "@/domain/custom-chart-vocabulary";
import Button from "./Button.vue";
import LoadingState from "./LoadingState.vue";
import ToggleChip from "./ToggleChip.vue";
import SegmentedControl from "./SegmentedControl.vue";
import BoardBuilder from "./BoardBuilder.vue";
import { t, tp } from "../i18n";

// el constructor vive en el editor de informes; `numberOnly`: para un bloque KPI, la gráfica es siempre una cifra
const props = defineProps<{ experimentId: string; range: RangeParams; numberOnly?: boolean }>();
const emit = defineEmits<{ created: [metric: SavedCustomMetricDto] }>();

const api = useTraceApi();
const identityApi = useIdentityApi();
const $q = useQuasar();
// sin router (el panel suelto en los tests) el enlace al catálogo simplemente no navega
const router = inject(routerKey, null);
const { can } = usePermissions();

// ---- nombres de negocio editados en el catálogo (ADR-078): tienen prioridad sobre el diccionario y lo humanizado ----
const catalogEntries = ref<ChartCatalogEntryDto[]>([]);
const names = computed(() => buildNames(catalogEntries.value));
const showCatalog = ref(false);
async function loadCatalog() {
  try {
    catalogEntries.value = await identityApi.listChartCatalog(props.experimentId);
  } catch {
    // sin catálogo las gráficas siguen funcionando con los nombres automáticos
    catalogEntries.value = [];
  }
}

// ---- renombrar un paso sin salir del selector (ADR-079): lápiz junto al chip, Enter guarda, Esc cancela, vacío = automático ----
const editingStep = ref<string | null>(null);
const stepDraft = ref("");
const stepRenameError = ref("");
function startRename(stepType: string) {
  editingStep.value = stepType;
  stepDraft.value = catalogEntries.value.find((e) => e.kind === "step" && e.key === stepType)?.displayName ?? "";
  stepRenameError.value = "";
}
async function commitRename() {
  const stepType = editingStep.value;
  if (!stepType) return;
  const name = stepDraft.value.trim();
  const current = catalogEntries.value.find((e) => e.kind === "step" && e.key === stepType) ?? null;
  if (name === (current?.displayName ?? "")) {
    editingStep.value = null;
    return;
  }
  try {
    const saved = await identityApi.saveChartCatalogEntry(props.experimentId, { kind: "step", key: stepType, displayName: name === "" ? null : name, visibility: current?.visibility });
    catalogEntries.value = [...catalogEntries.value.filter((e) => !(e.kind === "step" && e.key === stepType)), ...(saved ? [saved] : [])];
    editingStep.value = null;
  } catch (error) {
    stepRenameError.value = (error as { fields?: Record<string, string> }).fields?.displayName ?? (error as Error).message;
  }
}
const isRenamed = (stepType: string) => !!catalogEntries.value.find((e) => e.kind === "step" && e.key === stepType)?.displayName;

type Result = { points: CustomMetricPointDto[]; timeseries: { bucketStart: string; points: CustomMetricPointDto[] }[] };

// ---- descubrimiento (ADR-027): lo que hay en las trazas del usuario, presentado con nombres de negocio (ADR-057) ----
const stepKinds = ref<{ stepType: string; count: number }[]>([]);
const stepKindsLoading = ref(false);
async function loadStepKinds() {
  stepKindsLoading.value = true;
  try {
    const { items } = await api.getStepKinds(props.range);
    stepKinds.value = items;
  } catch {
    stepKinds.value = [];
  } finally {
    stepKindsLoading.value = false;
  }
}
// atributos vistos en las herramientas: dicen si hay un harness enviando los suyos, para ofrecer sus preguntas
const toolAttributeKeys = ref<string[]>([]);
async function loadToolAttributeKeys() {
  try {
    const { items } = await api.getAttributeKeys({ ...props.range, stepTypes: ["tool"] });
    toolAttributeKeys.value = items.map((k) => k.key);
  } catch {
    toolAttributeKeys.value = [];
  }
}
// para una cifra solo se ofrecen preguntas que se responden con un número
const templates = computed(() => (props.numberOnly ? numberTemplatesFor(stepKinds.value.map((s) => s.stepType), names.value) : templatesFor(stepKinds.value.map((s) => s.stepType), names.value, toolAttributeKeys.value)));
const QUESTIONS_COLLAPSED = 6;
const showAllQuestions = ref(false);
const questionsOpen = ref(false);
const visibleQuestions = computed(() => (showAllQuestions.value ? templates.value : templates.value.slice(0, QUESTIONS_COLLAPSED)));

// el tablero de tarjetas no mide nada: tiene su propio constructor
const mode = ref<"chart" | "board">("chart");
const modes = computed(() => [
  { value: "chart", label: t("chartBoard.mode_chart"), testid: "mode-chart" },
  { value: "board", label: t("chartBoard.mode_board"), testid: "mode-board" },
]);

// ---- estado del builder ----
const chartType = ref<CustomMetricDefinitionDto["chartType"]>(props.numberOnly ? "number" : "line");
const chartTypeTouched = ref(!!props.numberOnly);
const selectedSteps = ref<string[]>([]);
const hasSteps = computed(() => selectedSteps.value.length > 0);
/** Desglose y condiciones solo tienen sentido sobre un único paso: con varios, la gráfica compara un paso por serie. */
const singleStep = computed(() => (selectedSteps.value.length === 1 ? selectedSteps.value[0]! : ""));
const multiStep = computed(() => selectedSteps.value.length > 1);
const metric = ref<CustomMetricDefinitionDto["metric"]>("count");
/** el número que miden las métricas sobre un atributo (ADR-078, fase 3) */
const metricAttribute = ref("");
const groupByAttribute = ref("");
const showTechnical = ref(false);
const activeTemplate = ref<string | null>(null);

const attributeKeys = ref<AttributeInfo[]>([]);
const attributeKeysLoading = ref(false);

async function loadAttributeKeys() {
  attributeKeys.value = [];
  if (!singleStep.value) return;
  attributeKeysLoading.value = true;
  try {
    const { items } = await api.getAttributeKeys({ ...props.range, stepTypes: [singleStep.value] });
    attributeKeys.value = items;
    // el número elegido pudo no existir en este paso o rango: se vuelve a contar en vez de medir algo que no hay
    if (isAttributeMetric(metric.value) && !items.some((k) => k.key === metricAttribute.value && isMeasure(k))) resetMeasure();
  } catch {
    attributeKeys.value = [];
  } finally {
    attributeKeysLoading.value = false;
  }
}

interface FilterRow {
  attribute: string;
  values: { value: string; count: number }[];
  selected: Set<string>;
  loading: boolean;
}
const filterRows = ref<FilterRow[]>([]);

function addFilterRow() {
  filterRows.value.push({ attribute: "", values: [], selected: new Set(), loading: false });
}
function removeFilterRow(index: number) {
  filterRows.value.splice(index, 1);
}
async function loadFilterRowValues(row: FilterRow) {
  row.values = [];
  row.selected = new Set();
  if (!row.attribute || !singleStep.value) return;
  row.loading = true;
  try {
    const { items } = await api.getAttributeValues({ ...props.range, stepTypes: [singleStep.value], attribute: row.attribute });
    row.values = items;
  } catch {
    row.values = [];
  } finally {
    row.loading = false;
  }
}
function toggleFilterRowValue(row: FilterRow, value: string) {
  if (row.selected.has(value)) row.selected.delete(value);
  else row.selected.add(value);
  row.selected = new Set(row.selected);
}

/** Vuelve a contar: una métrica sobre un número solo vale para un paso concreto y un número que exista en él. */
function resetMeasure() {
  metric.value = "count";
  metricAttribute.value = "";
}

function toggleStep(id: string) {
  activeTemplate.value = null;
  if (isAttributeMetric(metric.value)) resetMeasure();
  selectedSteps.value = selectedSteps.value.includes(id) ? selectedSteps.value.filter((x) => x !== id) : [...selectedSteps.value, id];
  groupByAttribute.value = "";
  filterRows.value = [];
  void loadAttributeKeys();
}

function pickChartType(t: CustomMetricDefinitionDto["chartType"]) {
  chartType.value = t;
  chartTypeTouched.value = true;
}

async function applyTemplate(t: ChartTemplate) {
  const d = t.definition;
  activeTemplate.value = t.id;
  selectedSteps.value = [...d.stepTypes];
  metric.value = d.metric;
  metricAttribute.value = d.metricAttribute ?? "";
  groupByAttribute.value = d.groupByAttribute ?? "";
  chartType.value = d.chartType;
  chartTypeTouched.value = true;
  filterRows.value = [];
  nameTouched.value = false;
  newChartName.value = suggestName(currentDefinition(), names.value);
  await loadAttributeKeys();
}

function currentDefinition(): CustomMetricDefinitionDto {
  return {
    chartType: chartType.value,
    stepTypes: [...selectedSteps.value],
    metric: metric.value,
    metricAttribute: isAttributeMetric(metric.value) ? metricAttribute.value || null : null,
    groupByAttribute: groupByAttribute.value.trim() || null,
    filters: filterRows.value
      .filter((r) => r.attribute && r.selected.size > 0)
      .map((r) => ({ attribute: r.attribute, values: [...r.selected] })),
  };
}

const description = computed(() => describeDefinition(currentDefinition(), names.value));

// ---- nombre sugerido: se rellena solo hasta que la persona lo edita ----
const newChartName = ref("");
const nameTouched = ref(false);
watch(
  () => suggestName(currentDefinition(), names.value),
  (suggested) => {
    if (!nameTouched.value && hasSteps.value) newChartName.value = suggested;
  },
);

// ---- el tipo de gráfica se sugiere solo hasta que la persona elige uno ----
watch(selectedSteps, () => {
  groupByAttribute.value = "";
  filterRows.value = [];
  void loadAttributeKeys();
});
watch(groupByAttribute, (g) => {
  if (!chartTypeTouched.value) chartType.value = suggestChartType(g || null);
});

// ---- vista previa en vivo ----
const previewResult = ref<Result | null>(null);
const previewLoading = ref(false);
const previewError = ref<string | null>(null);
let previewTimer: ReturnType<typeof setTimeout> | undefined;
let previewSeq = 0;

async function runPreview() {
  const seq = ++previewSeq;
  // una métrica sobre un número sin número elegido todavía no se puede calcular
  if (!hasSteps.value || (isAttributeMetric(metric.value) && !metricAttribute.value)) {
    previewResult.value = null;
    summary.value = null;
    previewLoading.value = false;
    return;
  }
  previewLoading.value = true;
  previewError.value = null;
  try {
    const res = await api.queryCustomMetric(currentDefinition(), props.range);
    if (seq === previewSeq) {
      previewResult.value = res;
      void runSummary(seq);
    }
  } catch (err) {
    if (seq !== previewSeq) return;
    previewError.value = err instanceof Error ? err.message : t("customChartsPanel.could_not_compute_the_chart");
    previewResult.value = null;
  } finally {
    if (seq === previewSeq) previewLoading.value = false;
  }
}

// ---- cifra global y comparación con el periodo anterior (sin desglose, para que la cifra sea el total real) ----
const summary = ref<{ current: number; previous: number } | null>(null);

async function runSummary(seq: number) {
  summary.value = null;
  const def: CustomMetricDefinitionDto = { ...currentDefinition(), groupByAttribute: null, chartType: "number" };
  try {
    const [cur, prev] = await Promise.all([api.queryCustomMetric(def, props.range), api.queryCustomMetric(def, previousRange(props.range))]);
    if (seq !== previewSeq) return;
    summary.value = { current: singleNumber(metric.value, cur.points), previous: singleNumber(metric.value, prev.points) };
  } catch {
    if (seq === previewSeq) summary.value = null;
  }
}

watch(
  () => JSON.stringify(currentDefinition()),
  () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => void runPreview(), 300);
  },
);
onBeforeUnmount(() => clearTimeout(previewTimer));

function resetBuilder() {
  selectedSteps.value = [];
  activeTemplate.value = null;
  metric.value = "count";
  metricAttribute.value = "";
  groupByAttribute.value = "";
  chartType.value = props.numberOnly ? "number" : "line";
  chartTypeTouched.value = !!props.numberOnly;
  filterRows.value = [];
  attributeKeys.value = [];
  previewResult.value = null;
  summary.value = null;
  previewError.value = null;
  newChartName.value = "";
  nameTouched.value = false;
}

// ---- opciones de ECharts a partir del resultado (compartido con MetricReportView, ADR-035) ----
const present = (result: Parameters<typeof presentResult>[0], def: Parameters<typeof presentResult>[1]) => presentResult(result, def, names.value);
function optionFor(result: Result, def: Pick<CustomMetricDefinitionDto, "groupByAttribute" | "metric">, type: CustomMetricDefinitionDto["chartType"]): EChartsCoreOption {
  return customMetricChartOption(present(result, def), type, $q.dark.isActive, def.metric);
}

const previewOption = computed(() =>
  previewResult.value && chartType.value !== "table" && chartType.value !== "number" ? optionFor(previewResult.value, currentDefinition(), chartType.value) : null,
);
const previewRows = computed(() => (previewResult.value ? present(previewResult.value, currentDefinition()).points : []));
const headline = computed(() => {
  if (!summary.value || (multiStep.value && metric.value !== "count")) return null;
  const { current, previous } = summary.value;
  return {
    value: formatMetricValue(metric.value, current),
    previous: formatMetricValue(metric.value, previous),
    change: describeChange(metric.value, current, previous),
    overall: !!groupByAttribute.value,
  };
});
const outlier = computed(() => (groupByAttribute.value ? findOutlier(metric.value, previewRows.value) : null));

// ---- guardar ----
const saving = ref(false);

async function saveChart() {
  if (!newChartName.value.trim() || !hasSteps.value) return;
  saving.value = true;
  try {
    const metric = await identityApi.createCustomMetric(props.experimentId, newChartName.value.trim(), currentDefinition());
    resetBuilder();
    emit("created", metric);
  } finally {
    saving.value = false;
  }
}

// la primera carga muestra el loader de MemTrace en vez de un panel a medias; los cambios de rango o de experimento refrescan sin vaciarlo
const ready = ref(false);
void Promise.all([loadStepKinds(), loadToolAttributeKeys(), loadCatalog()]).finally(() => { ready.value = true; });
watch(() => props.range, () => { void loadStepKinds(); void loadToolAttributeKeys(); });
watch(() => props.experimentId, () => { void loadCatalog(); });

const CHART_TYPES: { value: CustomMetricDefinitionDto["chartType"]; label: string }[] = [
  { value: "line", get label() { return t("customChartsPanel.over_time"); } },
  { value: "bar", get label() { return t("customChartsPanel.bars"); } },
  { value: "pie", get label() { return t("customChartsPanel.pie"); } },
  { value: "area", get label() { return t("customChartsPanel.area"); } },
  { value: "number", get label() { return t("customChartsPanel.single_number"); } },
  { value: "table", get label() { return t("customChartsPanel.table"); } },
];
/** "Based on 1,284 tool calls": cuántos datos hay detrás de cada pregunta. */
function templateBasis(tpl: ChartTemplate): string {
  const n = stepKinds.value.filter((s) => tpl.requires.includes(s.stepType)).reduce((sum, s) => sum + s.count, 0);
  return t("customChartsPanel.based_on_count_steps", { count: n.toLocaleString(), steps: stepLabel(tpl.requires[0] ?? "", names.value).toLowerCase() });
}
/** Los números de este paso que se pueden medir. Con varios pasos no hay una lista común: la medida pide un único paso. */
const measureAttributes = computed(() => (singleStep.value ? attributeKeys.value.filter(isMeasure) : []));
const METRICS = computed(() => [
  ...SELECTABLE_METRICS.map((value) => ({ value, label: METRIC_LABELS[value] })),
  ...(measureAttributes.value.length > 0 ? ATTRIBUTE_METRICS.map((value) => ({ value, label: METRIC_LABELS[value] })) : []),
]);
const measureOptions = computed(() => measureAttributes.value.map((k) => ({ label: attributeLabel(k.key, names.value), value: k.key })));
// al elegir una métrica sobre un número se propone el primero, para que la gráfica se calcule sin un paso más
watch(metric, (m) => {
  if (isAttributeMetric(m) && !metricAttribute.value && measureAttributes.value[0]) metricAttribute.value = measureAttributes.value[0].key;
  if (!isAttributeMetric(m)) metricAttribute.value = "";
});
const metricLabel = (def: { metric: CustomMetricDefinitionDto["metric"]; metricAttribute?: string | null }) => metricColumnLabel(def, names.value);

/** Lo que la persona decidió en el catálogo para un atributo: forzar que se vea, que se oculte, o dejarlo a la clasificación. */
const visibilityOf = (key: string): Visibility => catalogEntries.value.find((e) => e.kind === "attribute" && e.key === key)?.visibility ?? "auto";

/**
 * Los selectores ofrecen las categorías y las medidas; esconden los ids, los textos libres y los detalles técnicos (ADR-078) salvo que
 * la persona lo pida, los fuerce desde el catálogo o ya estén elegidos en la gráfica.
 */
const visibleAttributeKeys = computed(() =>
  attributeKeys.value.filter(
    (k) => showTechnical.value || isAttributeShown(k, visibilityOf(k.key)) || k.key === groupByAttribute.value || filterRows.value.some((r) => r.attribute === k.key),
  ),
);
const hiddenTechnicalCount = computed(() => attributeKeys.value.length - visibleAttributeKeys.value.length);
const groupByOptions = computed(() => [
  { label: t("customChartsPanel.don_t_break_down"), value: "" },
  ...visibleAttributeKeys.value.map((k) => ({ label: attributeLabel(k.key, names.value), value: k.key })),
]);
const filterAttributeOptions = computed(() => [
  { label: t("customChartsPanel.choose_a_detail"), value: "" },
  ...visibleAttributeKeys.value.map((k) => ({ label: attributeLabel(k.key, names.value), value: k.key })),
]);
// ---- constructor plegado: cada control es una fila cerrada con su valor actual como resumen ----
const folds = reactive({ see: false, measure: false, split: false, filter: false });
const seeSummary = computed(() => (hasSteps.value ? selectedSteps.value.map((s) => stepLabel(s, names.value)).join(", ") : t("customChartsPanel.pick_one_or_several_summary", { count: stepKinds.value.length })));
const measureSummary = computed(() => {
  const label = METRICS.value.find((m) => m.value === metric.value)?.label ?? "";
  return isAttributeMetric(metric.value) && metricAttribute.value ? `${label} · ${attributeLabel(metricAttribute.value, names.value)}` : label;
});
const splitSummary = computed(() => (groupByAttribute.value ? attributeLabel(groupByAttribute.value, names.value) : t("customChartsPanel.dont_break_down_short")));
const filterSummary = computed(() => (filterRows.value.length ? tp("customChartsPanel.conditions", filterRows.value.length) : t("customChartsPanel.no_conditions")));
const groupHeader = (def: Pick<CustomMetricDefinitionDto, "groupByAttribute">) => (def.groupByAttribute ? attributeLabel(def.groupByAttribute, names.value) : t("customChartsPanel.step"));
</script>

<template>
  <section class="custom-charts embedded">
    <LoadingState v-if="!ready" data-testid="charts-loading" />
    <template v-else>
    <SegmentedControl v-if="!numberOnly" class="self-start" :options="modes" :model-value="mode" @update:model-value="mode = $event as typeof mode" />
    <BoardBuilder v-if="mode === 'board'" :experiment-id="experimentId" :range="range" @created="emit('created', $event)" />
    <div v-else class="cc-grid">
      <div class="cc-builder">
        <template v-if="templates.length && !hasSteps">
          <div class="eyebrow">{{ t("customChartsPanel.step_question") }}</div>
          <div class="question-list">
            <button v-for="t in visibleQuestions" :key="t.id" type="button" class="question-card" @click="applyTemplate(t)">
              <svg class="q-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V10M12 21V4M19 21v-7" /></svg>
              <span class="q-main">
                <span class="q-text">{{ t.question }}</span>
                <span class="q-basis">{{ templateBasis(t) }}</span>
              </span>
              <svg class="q-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
          <Button class="self-start" variant="link" v-if="templates.length > QUESTIONS_COLLAPSED" @click="showAllQuestions = !showAllQuestions">
            {{ showAllQuestions ? "Show fewer questions" : `Show all ${templates.length} questions` }}
          </Button>
          <div class="cc-divider" />
        </template>
        <div class="eyebrow">{{ t("customChartsPanel.step_adjust") }}</div>

        <div class="folds">
          <div class="fold" :class="{ open: folds.see }">
            <button type="button" class="fold-head" :aria-expanded="folds.see" data-testid="fold-see" @click="folds.see = !folds.see">
              <span class="fold-label">{{ t("customChartsPanel.i_want_to_see") }}</span>
              <span class="fold-summary">{{ seeSummary }}</span>
              <svg class="fold-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div v-show="folds.see" class="fold-body">
              <span class="hint">{{ t("customChartsPanel.pick_one_or_several_to_compare") }}</span>
              <div class="chip-select">
                <span v-if="stepKindsLoading" class="hint">{{ t("customChartsPanel.loading") }}</span>
                <span v-else-if="!stepKinds.length" class="hint">{{ t("customChartsPanel.no_activity_in_this_range_yet") }}</span>
                <template v-for="k in stepKinds" :key="k.stepType">
                  <span v-if="editingStep === k.stepType" class="chip-edit">
                    <input v-model="stepDraft" type="text" maxlength="80" :placeholder="stepLabel(k.stepType)" :aria-label="t('customChartsPanel.name_for_step', { step: k.stepType })" data-testid="step-rename-input" autofocus @keydown.enter.prevent="commitRename" @keydown.esc.stop.prevent="editingStep = null" @blur="commitRename" />
                  </span>
                  <span v-else class="chip-wrap" :class="{ renamed: isRenamed(k.stepType) }">
                    <ToggleChip :pressed="selectedSteps.includes(k.stepType)" :count="k.count.toLocaleString()" @click="toggleStep(k.stepType)">{{ stepLabel(k.stepType, names) }}</ToggleChip>
                    <Button v-if="can('catalog:manage')" variant="icon" size="sm" class="chip-pencil" :aria-label="t('customChartsPanel.rename_step', { step: stepLabel(k.stepType, names) })" :data-testid="`rename-step-${k.stepType}`" @click="startRename(k.stepType)">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
                    </Button>
                  </span>
                </template>
              </div>
              <span v-if="stepRenameError" class="hint error-text" role="alert" data-testid="step-rename-error">{{ stepRenameError }}</span>
            </div>
          </div>

          <div class="fold" :class="{ open: folds.measure }">
            <button type="button" class="fold-head" :aria-expanded="folds.measure" data-testid="fold-measure" @click="folds.measure = !folds.measure">
              <span class="fold-label">{{ t("customChartsPanel.measured_as") }}</span>
              <span class="fold-summary">{{ measureSummary }}</span>
              <svg class="fold-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div v-show="folds.measure" class="fold-body">
              <Select v-model="metric" :options="METRICS" :disabled="!hasSteps" data-testid="metric-select" />
              <template v-if="isAttributeMetric(metric)">
                <label class="sub-label">{{ t("customChartsPanel.of_which_number") }}</label>
                <Select v-model="metricAttribute" :options="measureOptions" data-testid="measure-select" />
              </template>
              <span v-else-if="singleStep && !measureAttributes.length && !attributeKeysLoading" class="hint" data-testid="no-measures">{{ t("customChartsPanel.this_step_has_no_numbers_to") }}</span>
            </div>
          </div>

          <div v-if="!numberOnly" class="fold" :class="{ open: folds.split }">
            <button type="button" class="fold-head" :aria-expanded="folds.split" data-testid="fold-split" @click="folds.split = !folds.split">
              <span class="fold-label">{{ t("customChartsPanel.split_by_optional") }}</span>
              <span class="fold-summary">{{ splitSummary }}</span>
              <svg class="fold-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div v-show="folds.split" class="fold-body">
              <Select v-model="groupByAttribute" :options="groupByOptions" :disabled="!singleStep" />
              <span v-if="attributeKeysLoading" class="hint">{{ t("customChartsPanel.loading_details") }}</span>
              <span v-else-if="multiStep" class="hint">{{ t(chartType === "line" || chartType === "area" ? "customChartsPanel.comparing.line" : "customChartsPanel.comparing.bar", { count: selectedSteps.length }) }}</span>
              <span v-else-if="singleStep && !visibleAttributeKeys.length" class="hint">{{ t("customChartsPanel.nothing_to_split_by_for_this") }}</span>
              <Button class="self-start" variant="link" v-if="singleStep && (hiddenTechnicalCount > 0 || showTechnical)" @click="showTechnical = !showTechnical">
                {{ showTechnical ? "Show fewer details" : `Show ${hiddenTechnicalCount} more detail${hiddenTechnicalCount === 1 ? "" : "s"}` }}
              </Button>
            </div>
          </div>

          <div class="fold" :class="{ open: folds.filter }">
            <button type="button" class="fold-head" :aria-expanded="folds.filter" data-testid="fold-filter" @click="folds.filter = !folds.filter">
              <span class="fold-label">{{ t("customChartsPanel.only_when_optional") }}</span>
              <span class="fold-summary">{{ filterSummary }}</span>
              <svg class="fold-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div v-show="folds.filter" class="fold-body">
              <div v-for="(row, i) in filterRows" :key="i" class="filter-block">
                <div class="filter-row">
                  <Select v-model="row.attribute" :options="filterAttributeOptions" :disabled="!singleStep" @update:model-value="loadFilterRowValues(row)" />
                  <Button variant="icon" size="sm" :aria-label="t('customChartsPanel.remove_condition')" @click="removeFilterRow(i)"><q-icon name="close" size="16px" /></Button>
                </div>
                <div v-if="row.attribute" class="value-box">
                  <span v-if="row.loading" class="hint">{{ t("customChartsPanel.loading_values") }}</span>
                  <span v-else-if="!row.values.length" class="hint">{{ t("customChartsPanel.no_values_found_for_this_detail") }}</span>
                  <template v-else>
                    <span class="hint">{{ t("customChartsPanel.only_include_these") }}</span>
                    <div class="chip-select">
                      <ToggleChip v-for="v in row.values" :key="v.value" :pressed="row.selected.has(v.value)" :count="v.count" @click="toggleFilterRowValue(row, v.value)">{{ v.value }}</ToggleChip>
                    </div>
                  </template>
                </div>
              </div>
              <div>
                <Button variant="link" class="add-condition" :disabled="!singleStep" @click="addFilterRow">{{ t("customChartsPanel.add_condition") }}</Button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="can('catalog:manage')" class="catalog-links">
          <Button size="sm" data-testid="open-catalog" @click="showCatalog = true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
            {{ t("customChartsPanel.customize_names") }}
          </Button>
        </div>
        <ChartCatalogEditor v-if="showCatalog" :experiment-id="experimentId" :range="range" :entries="catalogEntries" @close="showCatalog = false" @changed="catalogEntries = $event" />

        <template v-if="templates.length && hasSteps">
          <div class="cc-divider" />
          <Button class="self-start" variant="link" @click="questionsOpen = !questionsOpen">
            {{ questionsOpen ? "Hide questions" : `Try another question (${templates.length})` }}
          </Button>
          <div v-if="questionsOpen" class="pill-row">
            <ToggleChip v-for="t in templates" :key="t.id" :pressed="activeTemplate === t.id" @click="applyTemplate(t)">{{ t.question }}</ToggleChip>
          </div>
        </template>
      </div>

      <div class="cc-preview-card" :class="{ empty: !hasSteps }">
        <template v-if="!hasSteps">
          <div class="ghost" aria-hidden="true">
            <div v-for="w in [200, 150, 110, 60]" :key="w" class="ghost-row"><span class="ghost-label" /><span class="ghost-bar" :style="{ width: w + 'px' }" /></div>
          </div>
          <div class="cc-title">{{ t("customChartsPanel.your_chart_appears_here") }}</div>
          <p class="hint cc-sub">{{ t("customChartsPanel.choose_a_question_on_the_left") }}</p>
        </template>

        <template v-else>
          <div class="eyebrow step-preview">{{ t("customChartsPanel.step_preview") }}</div>
          <div class="preview-head">
            <div class="preview-name">
              <TextInput v-model="newChartName" :placeholder="t('customChartsPanel.name_this_chart')" @update:model-value="nameTouched = true" />
              <span class="hint">{{ description }}</span>
            </div>
            <SegmentedControl v-if="!numberOnly" class="seg" :aria-label="t('customChartsPanel.chart_type')" :options="CHART_TYPES.map((t) => ({ value: t.value, label: t.label, class: 'seg-btn' }))" :model-value="chartType" @update:model-value="pickChartType($event as typeof chartType)" />
          </div>

          <div class="preview-body" :class="{ stale: previewLoading }">
            <p v-if="previewError" class="error-text">{{ previewError }}</p>

            <div v-if="headline" class="headline">
              <span class="headline-value">{{ headline.value }}</span>
              <span v-if="headline.change" class="delta" :class="headline.change.tone">{{ headline.change.label }}</span>
              <span class="hint">{{ headline.overall ? t("customChartsPanel.overall") : "" }}{{ headline.overall && headline.change ? " · " : "" }}{{ headline.change ? t("customChartsPanel.vs_previous_period_previous", { previous: headline.previous }) : "" }}</span>
            </div>

            <template v-if="previewResult">
              <table v-if="chartType === 'table'" class="result-table">
                <thead><tr><th>{{ groupHeader({ groupByAttribute: groupByAttribute || null }) }}</th><th>{{ metricLabel({ metric, metricAttribute }) }}</th></tr></thead>
                <tbody><tr v-for="p in previewRows" :key="p.label"><td>{{ p.label }}</td><td>{{ formatMetricValue(metric, p.value) }}</td></tr></tbody>
              </table>
              <EChart v-else-if="previewOption" :option="previewOption" height="240px" :label="t('customChartsPanel.custom_chart_preview')" />
              <p v-if="!previewResult.points.length && !previewResult.timeseries.length" class="hint">{{ t("customChartsPanel.no_data_for_this_combination_in") }}</p>
            </template>
            <p v-else-if="!previewError" class="hint">{{ t("customChartsPanel.loading") }}</p>

            <div v-if="outlier" class="insight">
              <q-icon name="warning_amber" size="18px" />
              <span><b>{{ outlier.label }}</b> {{ outlier.text }}</span>
            </div>
          </div>

          <div class="preview-foot">
            <span class="hint foot-hint">{{ chartTypeTouched ? "" : t("customChartsPanel.chart_type_suggested_for_this_data") }}</span>
            <Button @click="resetBuilder">{{ t("customChartsPanel.start_over") }}</Button>
            <Button variant="primary" :disabled="!previewResult || !newChartName.trim()" :loading="saving" @click="saveChart">{{ t("customChartsPanel.save_and_add") }}</Button>
          </div>
        </template>
      </div>
    </div>

    </template>
  </section>
</template>

<style scoped>
.detail-panel {
  padding: 28px;
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  box-shadow: var(--mt-shadow);
}
.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--mt-line);
}
.panel-header h3 {
  margin: 0 0 4px;
  font-size: var(--mt-fs-lg);
  font-weight: 700;
  color: var(--mt-ink);
  letter-spacing: -0.01em;
}
.custom-charts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.panel-hint {
  display: block;
  font-size: var(--mt-fs-md);
  color: var(--mt-muted);
}
.field {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field label {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.hint {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}

.chip-select {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm, 8px);
  padding: 10px;
  min-height: 40px;
  background: var(--mt-card);
}

.filter-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.filter-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 14px;
  margin-bottom: 4px;
  border-bottom: 1px dashed var(--mt-line-2);
}
.filter-block:last-of-type {
  border-bottom: none;
  padding-bottom: 6px;
}
.filter-block .filter-row select {
  flex: 1;
}
.result-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--mt-fs-md);
}
.result-table th,
.result-table td {
  text-align: left;
  padding: 6px 10px;
  border-bottom: 1px solid var(--mt-line-2);
}
.result-table th {
  color: var(--mt-muted);
  font-weight: 600;
  font-size: var(--mt-fs-sm);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.value-box {
  border: 1px solid var(--mt-line-2);
  border-radius: var(--mt-radius-sm, 8px);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.error-text {
  font-size: var(--mt-fs-md);
  color: var(--mt-err-ink);
  margin: 0;
}
.number-tile.small {
  font-size: var(--mt-fs-kpi);
  padding: 4px;
}
.saved-section {
  margin-top: 28px;
  padding-top: 24px;
  border-top: 1px solid var(--mt-line);
}
.saved-section-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}
.saved-section-head h4 {
  margin: 0;
  font-size: var(--mt-fs-md);
  font-weight: 700;
  color: var(--mt-ink);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.saved-section-head .panel-count {
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  color: var(--mt-muted);
}
.saved-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 14px;
}
.saved-card {
  background: var(--mt-card);
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg, 10px);
  padding: 14px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.saved-card:hover {
  border-color: var(--mt-muted);
  box-shadow: var(--mt-shadow);
}
.saved-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.saved-head .name {
  font-size: var(--mt-fs-md);
  font-weight: 600;
  color: var(--mt-ink);
}

.rename-btn { margin-left: 10px; }
.chip-wrap { display: inline-flex; align-items: center; gap: 2px; }
.chip-pencil { opacity: 0.45; }
.chip-wrap:hover .chip-pencil, .chip-pencil:focus-visible { opacity: 1; }
.chip-wrap.renamed :deep(.mt-chip) { border-style: dashed; }
.chip-edit input { height: 30px; padding: 0 10px; border: 1px solid var(--mt-accent); border-radius: 999px; background: transparent; color: var(--mt-ink); font: inherit; font-size: var(--mt-fs-md); }
.cc-grid {
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
@media (max-width: 1000px) {
  .cc-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.cc-builder,
.cc-preview-card {
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg, 10px);
  background: var(--mt-card);
}
.cc-builder {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cc-title {
  font-size: var(--mt-fs-read);
  font-weight: 800;
  color: var(--mt-ink);
}
.label-note {
  font-weight: 400;
  text-transform: none;
  letter-spacing: 0;
  color: var(--mt-muted);
}
.cc-sub {
  margin: 0;
}
.cc-divider {
  height: 1px;
  background: var(--mt-line-2);
}
.eyebrow {
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--mt-muted);
}
.question-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.question-card,
.pill {
  font-family: inherit;
  cursor: pointer;
  color: var(--mt-ink);
  background: var(--mt-card);
  border: 1px solid var(--mt-line);
  transition: border-color 0.15s ease, background 0.15s ease;
}
.question-card {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 7px 12px;
  border-radius: var(--mt-radius-sm, 8px);
}
.q-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.q-icon { flex: none; color: var(--mt-accent-text); }
.q-chev { flex: none; color: var(--mt-muted); }
.folds { display: flex; flex-direction: column; gap: 6px; }
.fold {
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm, 8px);
  background: var(--mt-card);
}
.fold-head {
  width: 100%;
  min-height: 44px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  border: none;
  border-radius: inherit;
  background: transparent;
  color: var(--mt-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.fold-head:hover { background: var(--mt-accent-tint); }
.fold-head:focus-visible { outline: 2px solid var(--mt-accent); outline-offset: -2px; }
.fold-label { flex: none; font-weight: 700; }
.fold-summary { flex: 1; min-width: 0; text-align: right; color: var(--mt-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fold-chev { flex: none; color: var(--mt-muted); transition: transform 0.15s ease; }
.fold.open .fold-chev { transform: rotate(180deg); }
.fold-body { display: flex; flex-direction: column; gap: 8px; padding: 4px 12px 12px; }
.catalog-links { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.question-card:hover,
.pill:hover {
  border-color: var(--mt-muted);
}
.q-text {
  font-size: var(--mt-fs-md);
  font-weight: 700;
}
.q-basis {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cc-preview-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  position: sticky;
  top: 76px;
}
.cc-preview-card.empty {
  border-style: dashed;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 24px;
  min-height: 280px;
  text-align: center;
}
.ghost {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 10px;
  opacity: 0.55;
}
.ghost-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ghost-label {
  width: 64px;
  height: 10px;
  border-radius: 5px;
  background: var(--mt-line);
}
.ghost-bar {
  height: 18px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--mt-accent) 25%, transparent);
}
.preview-head {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--mt-line-2);
}
.preview-name {
  flex: 1 1 260px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.preview-body {
  padding: 16px 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: opacity 0.15s ease;
}
.preview-body.stale {
  opacity: 0.6;
}
.headline {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
}
.headline-value {
  font-size: var(--mt-fs-kpi);
  font-weight: 800;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.delta {
  align-self: center;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: var(--mt-fs-sm);
  font-weight: 800;
  background: var(--mt-soft);
  color: var(--mt-muted);
}
.delta.bad {
  background: var(--mt-err-bg, #ffe4e9);
  color: var(--mt-err-ink);
}
.delta.good {
  background: var(--mt-ok-bg, #dcfce7);
  color: var(--mt-ok-ink, #15803d);
}
.insight {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--mt-radius-sm, 8px);
  background: var(--mt-warn-bg, #fef3c7);
  color: var(--mt-warn-ink, #92400e);
  font-size: var(--mt-fs-md);
}
.preview-foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--mt-line-2);
  border-radius: 0 0 var(--mt-radius-lg, 10px) var(--mt-radius-lg, 10px);
  background: var(--mt-soft);
}
.foot-hint {
  flex: 1;
}
.self-start { align-self: flex-start; }

/* ---- color: superficies neutras, un único acento (--mt-accent) solo en lo seleccionado ---- */
.panel-header h3,
.cc-title { color: var(--mt-ink); }
.question-card:hover,
.pill:hover { border-color: var(--mt-accent); background: var(--mt-accent-tint); }
.question-card:focus-visible { outline: 2px solid var(--mt-accent); outline-offset: 2px; }
.chip-select { background: var(--mt-card); }
.chip-select :deep(.mt-chip:not(.on)) {
  background: var(--mt-card);
  border-color: var(--mt-line);
  color: var(--mt-ink);
}
.chip-select :deep(.mt-chip:not(.on):hover) { border-color: var(--mt-accent); background: var(--mt-accent-tint); }
.chip-select :deep(.mt-chip.on),
.pill-row :deep(.mt-chip.on) { background: var(--mt-accent-tint); border-color: var(--mt-accent); color: var(--mt-accent-text); }
.pill-row :deep(.mt-chip:not(.on)) { background: var(--mt-card); border-color: var(--mt-line); color: var(--mt-ink); }
.cc-preview-card.empty { border-color: var(--mt-line); }
.ghost-label { background: var(--mt-line); }
.ghost-bar { background: var(--mt-accent-soft); opacity: 1; }
.preview-head { border-radius: var(--mt-radius-lg) var(--mt-radius-lg) 0 0; }
.preview-foot { background: var(--mt-soft); }
.saved-section-head .panel-count { background: var(--mt-soft); padding: 1px 8px; border-radius: 999px; }
.saved-card:hover { border-color: var(--mt-accent); }

/* ---- dentro del panel lateral: una sola columna en tres pasos, con «Save and add» siempre a la vista ---- */
.embedded .cc-grid { display: block; }
.embedded .cc-builder { border: none; padding: 0; background: transparent; }
.embedded .question-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
.embedded .cc-preview-card { display: contents; }
.embedded .cc-preview-card .ghost, .embedded .cc-preview-card.empty > * { display: none; }
.embedded .step-preview { margin: 14px 0 8px; }
.embedded .preview-head, .embedded .preview-body { border: 1px solid var(--mt-line); background: var(--mt-card); }
.embedded .preview-head { border-bottom-color: var(--mt-line-2); }
.embedded .preview-body { border-top: none; border-radius: 0 0 var(--mt-radius-lg) var(--mt-radius-lg); }
.embedded .preview-foot { position: sticky; bottom: -16px; z-index: 1; margin: 12px -24px -16px; padding: 12px 24px; }
</style>
