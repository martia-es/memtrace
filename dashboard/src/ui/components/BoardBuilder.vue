<script setup lang="ts">
/** Constructor de un tablero de tarjetas: qué es cada tarjeta, qué campo forma las columnas y qué datos se ven. */
import { computed, ref, watch } from "vue";
import type { BoardCardFieldDto, BoardSourceDto, CustomMetricDefinitionDto } from "@contract";
import type { SavedCustomMetricDto } from "@/application/identity-api";
import type { RangeParams } from "@/application/trace-api";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import ChartBoard from "./ChartBoard.vue";
import SegmentedControl from "./SegmentedControl.vue";
import Select from "./Select.vue";
import TextInput from "./TextInput.vue";
import ToggleChip from "./ToggleChip.vue";
import { t } from "../i18n";

const props = defineProps<{ experimentId: string; range: RangeParams }>();
const emit = defineEmits<{ created: [metric: SavedCustomMetricDto] }>();
const api = useTraceApi();
const identityApi = useIdentityApi();

const source = ref<BoardSourceDto>("conversations");
const columnBy = ref("status");
const fields = ref<BoardCardFieldDto[]>(["duration", "cost", "model"]);
const name = ref("");
const attributes = ref<string[]>([]);

async function loadAttributes() {
  try {
    const { items: steps } = await api.getStepKinds(props.range);
    const { items } = steps.length ? await api.getAttributeKeys({ ...props.range, stepTypes: steps.map((s) => s.stepType) }) : { items: [] };
    attributes.value = items.map((k) => k.key);
  } catch {
    attributes.value = [];
  }
}
watch(() => props.range, loadAttributes, { immediate: true });

const sources = computed(() => (["conversations", "spans", "sandboxes"] as const).map((v) => ({ value: v, label: t(`chartBoard.source.${v}`), testid: `board-source-${v}` })));
const columnOptions = computed(() => [
  ...(["status", "model", "user", "service"] as const).map((v) => ({ value: v as string, label: t(`chartBoard.field.${v}`) })),
  ...attributes.value.map((key) => ({ value: `attribute:${key}`, label: key })),
]);
const CARD_FIELDS: BoardCardFieldDto[] = ["duration", "cost", "tokens", "model", "user", "service", "date"];
const toggle = (f: BoardCardFieldDto) => (fields.value = fields.value.includes(f) ? fields.value.filter((x) => x !== f) : [...fields.value, f]);

const definition = computed<CustomMetricDefinitionDto>(() => ({
  chartType: "board",
  stepTypes: [],
  metric: "count",
  metricAttribute: null,
  groupByAttribute: null,
  filters: [],
  board: { source: source.value, columnBy: columnBy.value, fields: [...fields.value] },
}));
const suggested = computed(() => t("chartBoard.name", { source: t(`chartBoard.source.${source.value}`), field: columnOptions.value.find((o) => o.value === columnBy.value)?.label ?? "" }));

const saving = ref(false);
async function save() {
  saving.value = true;
  try {
    emit("created", await identityApi.createCustomMetric(props.experimentId, name.value.trim() || suggested.value, definition.value));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="board-builder">
    <div class="row"><span class="label">{{ t("chartBoard.cards_of") }}</span><SegmentedControl :options="sources" :model-value="source" @update:model-value="source = $event as BoardSourceDto" /></div>
    <div class="row"><span class="label">{{ t("chartBoard.columns_by") }}</span><Select v-model="columnBy" :options="columnOptions" data-testid="board-column-by" /></div>
    <div class="row">
      <span class="label">{{ t("chartBoard.on_card") }}</span>
      <ToggleChip v-for="f in CARD_FIELDS" :key="f" :pressed="fields.includes(f)" @click="toggle(f)">{{ t(`chartBoard.field.${f}`) }}</ToggleChip>
    </div>
    <div class="row">
      <TextInput v-model="name" :placeholder="suggested" :aria-label="t('customChartsPanel.name_this_chart')" />
      <Button variant="primary" :loading="saving" data-testid="board-save" @click="save">{{ t("customChartsPanel.save_and_add") }}</Button>
    </div>
    <ChartBoard :definition="definition" :experiment-id="experimentId" :range="range" />
  </div>
</template>

<style scoped>
.board-builder { display: flex; flex-direction: column; gap: 12px; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.label { font-size: var(--mt-fs-sm); font-weight: 600; color: var(--mt-muted); }
</style>
