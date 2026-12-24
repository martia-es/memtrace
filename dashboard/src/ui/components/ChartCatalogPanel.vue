<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { ChartCatalogEntryDto, SavedCustomMetricDto } from "@contract";
import { describeApiError } from "@/application/describe-api-error";
import type { RangeParams } from "@/application/trace-api";
import { attributeLabel, stepLabel } from "@/domain/custom-chart-vocabulary";
import { KIND_LABEL, automaticLabel, distinctLabel, hiddenReason, isAttributeShown, kindOf, type AttributeInfo, type Visibility } from "@/domain/attribute-visibility";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Card from "./Card.vue";
import Checkbox from "./Checkbox.vue";
import EmptyState from "./EmptyState.vue";
import FormField from "./FormField.vue";
import LoadingState from "./LoadingState.vue";
import MenuItem from "./MenuItem.vue";
import Pill from "./Pill.vue";
import Select from "./Select.vue";
import TabBar from "./TabBar.vue";
import TextInput from "./TextInput.vue";
import { t } from "../i18n";

/**
 * Data catalog a página completa: lista de pasos o atributos a la izquierda y el detalle del elegido a la derecha.
 * Cada elemento se guarda con su propio botón; lo escrito y no guardado se conserva al cambiar de elemento y de periodo.
 */
const props = defineProps<{ experimentId: string; range: RangeParams; entries: ChartCatalogEntryDto[]; readonly?: boolean; search?: string }>();
const emit = defineEmits<{ dirty: [count: number] }>();

const traces = useTraceApi();
const identity = useIdentityApi();

type Kind = "step" | "attribute";
interface Row {
  kind: Kind;
  key: string;
  count: number | null;
  info?: AttributeInfo;
}

const entries = ref<ChartCatalogEntryDto[]>([...props.entries]);
const steps = ref<{ stepType: string; count: number }[]>([]);
const attributes = ref<AttributeInfo[]>([]);
const charts = ref<SavedCustomMetricDto[] | null>(null);
const loading = ref(true);
const showHidden = ref(false);
const tab = ref<Kind>("step");
const selectedKey = ref<string | null>(null);

const MAX_STEPS_FOR_ATTRIBUTES = 20;
const MAX_EXAMPLES = 5;
let firstLoad = true;
let seq = 0;
async function load() {
  const mine = ++seq;
  loading.value = firstLoad;
  firstLoad = false;
  try {
    const found = (await traces.getStepKinds(props.range)).items;
    const types = found.slice(0, MAX_STEPS_FOR_ATTRIBUTES).map((s) => s.stepType);
    const keys = types.length > 0 ? (await traces.getAttributeKeys({ ...props.range, stepTypes: types })).items : [];
    if (mine !== seq) return;
    steps.value = found;
    attributes.value = keys;
  } catch {
    if (mine !== seq) return;
    steps.value = [];
    attributes.value = [];
  } finally {
    if (mine === seq) loading.value = false;
  }
}
watch(() => [props.range.from, props.range.to], () => void load(), { immediate: true });

async function loadCharts() {
  try {
    charts.value = await identity.listCustomMetrics(props.experimentId);
  } catch {
    charts.value = null; // sin permiso o caído: no se muestra la cifra en vez de decir «0»
  }
}
void loadCharts();

const id = (r: { kind: Kind; key: string }) => `${r.kind}:${r.key}`;
const entryOf = (r: { kind: Kind; key: string }) => entries.value.find((e) => e.kind === r.kind && e.key === r.key) ?? null;
const savedName = (r: Row) => entryOf(r)?.displayName ?? "";
const savedVisibility = (r: Row): Visibility => entryOf(r)?.visibility ?? "auto";
const automatic = (r: Row) => (r.kind === "step" ? stepLabel(r.key) : attributeLabel(r.key));

/** Lo detectado y, detrás, lo renombrado que hoy no tiene actividad: así siempre se puede deshacer. */
function rowsOf(kind: Kind): Row[] {
  const seen: Row[] =
    kind === "step"
      ? steps.value.map((s) => ({ kind, key: s.stepType, count: s.count }))
      : attributes.value.filter((a) => showHidden.value || isAttributeShown(a, entryOf({ kind, key: a.key })?.visibility ?? "auto") || entryOf({ kind, key: a.key })).map((a) => ({ kind, key: a.key, count: a.count, info: a }));
  const keys = new Set(seen.map((r) => r.key));
  const extra = entries.value.filter((e) => e.kind === kind && !keys.has(e.key)).map((e): Row => ({ kind, key: e.key, count: null }));
  return [...seen, ...extra];
}
const allRows = computed(() => ({ step: rowsOf("step"), attribute: rowsOf("attribute") }));
function matches(r: Row): boolean {
  const q = (props.search ?? "").trim().toLowerCase();
  return !q || [r.key, savedName(r), automatic(r)].some((s) => s.toLowerCase().includes(q));
}
const rows = computed(() => allRows.value[tab.value].filter(matches));
const selected = computed(() => rows.value.find((r) => r.key === selectedKey.value) ?? rows.value[0] ?? null);
const tabs = computed(() => [
  { id: "step", label: t("chartCatalogTable.steps"), count: allRows.value.step.filter(matches).length },
  { id: "attribute", label: t("chartCatalogTable.attributes"), count: allRows.value.attribute.filter(matches).length },
]);
function selectTab(next: string) {
  tab.value = next as Kind;
  selectedKey.value = null;
}

// borradores por elemento: sobreviven al cambiar de fila, pestaña, búsqueda o periodo
const names = reactive<Record<string, string>>({});
const visibilities = reactive<Record<string, Visibility>>({});
const errors = reactive<Record<string, string>>({});
const busy = ref<string | null>(null);
const draftName = (r: Row) => names[id(r)] ?? savedName(r);
const draftVisibility = (r: Row) => visibilities[id(r)] ?? savedVisibility(r);
const isDirty = (r: Row) => draftName(r).trim() !== savedName(r) || draftVisibility(r) !== savedVisibility(r);
const dirtyCount = computed(() => [...allRows.value.step, ...allRows.value.attribute].filter(isDirty).length);
watch(dirtyCount, (n) => emit("dirty", n), { immediate: true });

function forget(r: Row) {
  delete names[id(r)];
  delete visibilities[id(r)];
  delete errors[id(r)];
}

async function persist(r: Row, displayName: string | null, visibility: Visibility) {
  const key = id(r);
  busy.value = key;
  delete errors[key];
  try {
    if (displayName === null && visibility === "auto") {
      await identity.deleteChartCatalogEntry(props.experimentId, r.kind, r.key);
      entries.value = entries.value.filter((e) => !(e.kind === r.kind && e.key === r.key));
    } else {
      const saved = await identity.saveChartCatalogEntry(props.experimentId, { kind: r.kind, key: r.key, displayName, visibility });
      entries.value = [...entries.value.filter((e) => !(e.kind === r.kind && e.key === r.key)), ...(saved ? [saved] : [])];
    }
    forget(r);
  } catch (error) {
    errors[key] = (error as { fields?: Record<string, string> }).fields?.displayName ?? describeApiError(error as Error);
  } finally {
    busy.value = null;
  }
}
function save(r: Row) {
  if (props.readonly || !isDirty(r)) return;
  return persist(r, draftName(r).trim() || null, draftVisibility(r));
}
/** Devuelve el nombre al automático; lo forzado (mostrar u ocultar) se deshace con su propio selector. */
function reset(r: Row) {
  return persist(r, null, savedVisibility(r));
}

const visibilityOptions = (r: Row) => [
  { value: "auto" as Visibility, label: r.info ? automaticLabel(r.info) : t("chartCatalogTable.automatic") },
  { value: "shown" as Visibility, label: t("chartCatalogTable.always_show") },
  { value: "hidden" as Visibility, label: t("chartCatalogTable.always_hide") },
];

const usedIn = computed(() => {
  const r = selected.value;
  if (!r || charts.value === null) return null;
  return charts.value.filter(({ definition: d }) => (r.kind === "step" ? d.stepTypes.includes(r.key) : d.groupByAttribute === r.key || d.metricAttribute === r.key || d.filters.some((f) => f.attribute === r.key)));
});

const examples = ref<string[]>([]);
let exampleSeq = 0;
watch(
  () => [selected.value?.kind, selected.value?.key, steps.value, props.range.from, props.range.to],
  async () => {
    const mine = ++exampleSeq;
    examples.value = [];
    const r = selected.value;
    const stepTypes = steps.value.slice(0, MAX_STEPS_FOR_ATTRIBUTES).map((s) => s.stepType);
    if (!r || r.kind !== "attribute" || !r.info || stepTypes.length === 0) return;
    try {
      const found = (await traces.getAttributeValues({ ...props.range, stepTypes, attribute: r.key })).items;
      if (mine === exampleSeq) examples.value = found.slice(0, MAX_EXAMPLES).map((v) => v.value);
    } catch {
      // los ejemplos son un extra: sin ellos el resto del panel sigue sirviendo
    }
  },
  { immediate: true },
);
</script>

<template>
  <LoadingState v-if="loading" size="md" />
  <div v-else class="panel" data-testid="catalog-editor">
    <Card padding="none" class="list">
      <div class="head">
        <TabBar :tabs="tabs" :model-value="tab" @update:model-value="selectTab" />
        <Checkbox v-if="tab === 'attribute'" v-model="showHidden" class="toggle" data-testid="catalog-technical"> {{ t("chartCatalogTable.show_hidden_details") }}</Checkbox>
      </div>
      <EmptyState v-if="rows.length === 0" variant="compact" icon="search_off" :data-testid="`catalog-empty-${tab}`">{{ search ? t("chartCatalogTable.nothing_matches_your_search") : t("chartCatalogTable.nothing_detected_in_this_period") }}</EmptyState>
      <div v-else class="items">
        <MenuItem v-for="r in rows" :key="id(r)" class="item" :active="selected?.key === r.key" :data-testid="`catalog-row-${r.kind}-${r.key}`" @click="selectedKey = r.key">
          <span class="what">
            <span class="title">{{ savedName(r) || automatic(r) }}</span>
            <span class="key">{{ r.key }}</span>
          </span>
          <Pill v-if="isDirty(r)" tone="warn" :data-testid="`catalog-unsaved-${r.kind}-${r.key}`">{{ t("chartCatalogPage.not_saved") }}</Pill>
          <span class="count">{{ r.count === null ? "—" : r.count.toLocaleString() }}</span>
        </MenuItem>
      </div>
    </Card>

    <Card v-if="selected" :key="id(selected)" padding="lg" gap="md" class="detail" data-testid="catalog-detail">
      <div>
        <h3>{{ savedName(selected) || automatic(selected) }}</h3>
        <span class="key">{{ selected.key }}</span>
      </div>

      <FormField :label="t('chartCatalogPage.name_your_team_sees')" :error="errors[id(selected)]">
        <TextInput
          :model-value="draftName(selected)"
          maxlength="80"
          :placeholder="automatic(selected)"
          :disabled="readonly || busy === id(selected)"
          :data-testid="`catalog-input-${selected.kind}-${selected.key}`"
          @update:model-value="names[id(selected)] = String($event)"
          @enter="save(selected)"
        />
      </FormField>
      <p class="muted">{{ t("chartCatalogPage.used_in_every_chart") }}</p>

      <dl class="stats">
        <div>
          <dt>{{ t("chartCatalogPage.times_seen") }}</dt>
          <dd>{{ selected.count === null ? t("chartCatalogTable.no_activity_in_this_period") : selected.count.toLocaleString() }}</dd>
        </div>
        <div v-if="usedIn" data-testid="catalog-used-in">
          <dt>{{ t("chartCatalogPage.saved_charts_using_it") }}</dt>
          <dd>{{ usedIn.length }}</dd>
          <dd v-if="usedIn.length" class="muted">{{ usedIn.map((c) => c.name).join(", ") }}</dd>
        </div>
      </dl>

      <template v-if="selected.kind === 'attribute'">
        <p v-if="selected.info" class="muted">
          <Pill :data-testid="`catalog-kind-${selected.kind}-${selected.key}`">{{ KIND_LABEL[kindOf(selected.info)] }}</Pill>
          {{ distinctLabel(selected.info) }}
        </p>
        <FormField :label="t('chartCatalogPage.visibility')" :hint="selected.info ? (hiddenReason(selected.info, draftVisibility(selected)) ?? undefined) : undefined">
          <Select
            :model-value="draftVisibility(selected)"
            :options="visibilityOptions(selected)"
            :disabled="readonly || busy === id(selected)"
            :data-testid="`catalog-visibility-${selected.kind}-${selected.key}`"
            @update:model-value="visibilities[id(selected)] = $event"
          />
        </FormField>
        <div v-if="examples.length" data-testid="catalog-examples">
          <h4>{{ t("chartCatalogPage.example_values") }}</h4>
          <ul>
            <li v-for="v in examples" :key="v">{{ v }}</li>
          </ul>
        </div>
      </template>

      <div v-if="!readonly" class="actions">
        <Button v-if="isDirty(selected)" :disabled="busy !== null" data-testid="catalog-discard" @click="forget(selected)">{{ t("chartCatalogPage.discard") }}</Button>
        <Button v-if="savedName(selected)" :disabled="busy !== null" :data-testid="`catalog-reset-${selected.kind}-${selected.key}`" @click="reset(selected)">{{ t("chartCatalogTable.reset") }}</Button>
        <Button variant="primary" :disabled="!isDirty(selected) || busy !== null" :loading="busy === id(selected)" data-testid="catalog-save" @click="save(selected)">{{ t("chartCatalogPage.save") }}</Button>
      </div>
    </Card>
  </div>
</template>

<style scoped>
.panel { display: grid; grid-template-columns: minmax(280px, 380px) minmax(0, 1fr); gap: 14px; align-items: start; }
.head { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 10px 12px; }
.toggle { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.items { display: flex; flex-direction: column; max-height: 62vh; overflow-y: auto; }
.item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 14px; border-top: 1px solid var(--mt-line-2); border-radius: 0; }
.item.active { background: var(--mt-soft); }
.what { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.key { font-family: var(--mt-mono); font-size: var(--mt-fs-sm); color: var(--mt-muted); overflow: hidden; text-overflow: ellipsis; }
.count, .muted { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
h3 { margin: 0; font-size: var(--mt-fs-lg, 16px); }
h4 { margin: 0 0 4px; font-size: var(--mt-fs-md); }
p { margin: 0; }
ul { margin: 0; padding: 0; list-style: none; }
li { padding: 6px 0; border-top: 1px solid var(--mt-line-2); font-family: var(--mt-mono); font-size: var(--mt-fs-sm); overflow-wrap: anywhere; }
.stats { display: flex; flex-wrap: wrap; gap: 12px; margin: 0; }
.stats > div { flex: 1; min-width: min(200px, 100%); padding: 12px; border: 1px solid var(--mt-line); border-radius: var(--mt-radius-lg); }
dt { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
dd { margin: 0; }
dt + dd { font-size: var(--mt-fs-lg, 16px); font-weight: 700; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
@media (max-width: 899px) {
  .panel { grid-template-columns: minmax(0, 1fr); }
  .items { max-height: 40vh; }
}
</style>
