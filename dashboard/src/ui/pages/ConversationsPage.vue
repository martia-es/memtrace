<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import Select from "../components/Select.vue";
import type { ConversationSummaryDto, TraceSummaryDto } from "@contract";
import { conversationStory } from "@/domain/conversation-story";
import { computed, inject, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import { formatCostUsd, formatCount, formatDateTime, formatDuration, formatPercent, shortRevision } from "@/domain/format";
import { formatRelativeTime } from "../i18n/format";
import { mergeLatestConversations, mergeLatestTraces } from "@/domain/merge";
import EmptyState from "../components/EmptyState.vue";
import OnboardingGuide from "../components/OnboardingGuide.vue";
import ThreadDrawer from "../components/ThreadDrawer.vue";
import TraceCompareDrawer from "../components/TraceCompareDrawer.vue";
import { usePermissions } from "../composables/usePermissions";
import { olderFirst, parseCompare } from "@/domain/trace-compare";
import ErrorBanner from "../components/ErrorBanner.vue";
import AnnotationChip from "../components/AnnotationChip.vue";
import FeedbackChip from "../components/FeedbackChip.vue";
import AddToDatasetModal from "../components/AddToDatasetModal.vue";
import AddToQueueModal from "../components/AddToQueueModal.vue";
import BulkSelectionBar from "../components/BulkSelectionBar.vue";
import Checkbox from "../components/Checkbox.vue";
import Modal from "../components/Modal.vue";
import TraceAnnotationsPanel from "../components/TraceAnnotationsPanel.vue";
import StatusChip from "../components/StatusChip.vue";
import PageHeader from "../components/PageHeader.vue";
import TraceTable from "../components/TraceTable.vue";
import PromptChips from "../components/PromptChips.vue";
import Pill from "../components/Pill.vue";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { useLiveRefresh } from "../composables/useLiveRefresh";
import { LIVE_MIN_INTERVAL_MS } from "@/domain/refresh";
import { usePagedList } from "../composables/usePagedList";
import { useTraceApi } from "../composables/useTraceApi";
import { useExperimentRepo } from "../composables/useExperimentRepo";
import DataTable from "../components/DataTable.vue";
import { PROMOTE_BATCH_SIZE } from "@/domain/queue-promotion";
import LoadingState from "../components/LoadingState.vue";
import Card from "../components/Card.vue";
import SegmentedControl from "../components/SegmentedControl.vue";
import Button from "../components/Button.vue";
import Disclosure from "../components/Disclosure.vue";
import ConversationFilterBuilder from "../components/ConversationFilterBuilder.vue";
import LineIcon from "../components/LineIcon.vue";
import { TAB_ICONS } from "../tab-icons";
import Menu from "../components/Menu.vue";
import MenuItem from "../components/MenuItem.vue";
import { SEARCH_SCOPES, OPTIONAL_COLUMNS, OPERATOR_SYMBOL, formatMetricFilters, fromApiValue, parseHiddenColumns, type MetricFilter, type OptionalColumn, type SortKey } from "@/domain/conversation-filter";
import { RANGE_PRESETS } from "@/domain/time-range";
import { t, tp } from "../i18n";

const PAGE_SIZE = 50;
const api = useTraceApi();
const router = useRouter();
const route = useRoute();
const experimentId = computed(() => route.params.experimentId as string);
const currentExperiment = inject(CURRENT_EXPERIMENT, computed(() => null));
const f = useFilters();
const LIST_MODES = [{ value: "conversation", get label() { return t("conversationsPage.conversations"); }, class: "mode-conversations" }, { value: "flat", get label() { return t("conversationsPage.traces"); }, class: "mode-traces" }];
const grouped = computed(() => f.group.value === "conversation");
/** firma estable (texto) de los filtros por cifras: `watch` sobre el array saltaría con cualquier cambio de la URL */
const mfSig = computed(() => formatMetricFilters(f.metricFilters.value) ?? "");

// Ungrouped (default): all traces. Grouped: one row per conversation.
const traces = usePagedList<TraceSummaryDto>({
  key: (t) => t.traceId,
  load: (cursor, signal) => api.listTraces({ ...f.resolve(), service: f.service.value, hasErrors: f.hasErrors.value || undefined, minDurationMs: f.minDurationMs.value, text: f.text.value, revision: f.revision.value, promptName: f.prompt.value, promptVersion: f.promptVersion.value, limit: PAGE_SIZE, cursor }, signal),
  merge: mergeLatestTraces,
  onLoaded: () => liveRefresh.touch(),
});
const conversations = usePagedList<ConversationSummaryDto>({
  key: (c) => c.conversationId,
  load: (cursor, signal) => api.listConversations({ ...f.resolve(), service: f.service.value, hasErrors: f.hasErrors.value || undefined, text: f.text.value, revision: f.revision.value, harness: f.harness.value, promptName: f.prompt.value, promptVersion: f.promptVersion.value, searchIn: f.searchIn.value === "any" ? undefined : f.searchIn.value, filters: mfSig.value || undefined, sort: f.sort.value === "recent" ? undefined : f.sort.value, order: f.sort.value === "recent" && f.order.value === "desc" ? undefined : f.order.value, limit: PAGE_SIZE, cursor }, signal),
  merge: mergeLatestConversations,
  onLoaded: () => liveRefresh.touch(),
});
const active = computed(() => (grouped.value ? conversations : traces));

// ---- KPIs and filter options ----
const overview = useAsync((signal) => api.getOverview({ ...f.resolve(), service: f.service.value }, signal));
const kpis = computed(() => {
  const o = overview.data.value;
  if (!o) return [];
  return [
    { k: t("conversationsPage.conversations"), v: formatCount(o.totals.conversations), tone: "" },
    { k: t("conversationsPage.traces"), v: formatCount(o.totals.traces), tone: "" },
    { k: t("conversationsPage.latency_p95"), v: formatDuration(o.latencyMs.p95), tone: "" },
    { k: t("conversationsPage.error_rate"), v: formatPercent(o.totals.errorRate), tone: o.totals.errorRate > 0 ? "bad" : "" },
    { k: t("conversationsPage.tokens"), v: formatCount(o.totals.totalTokens), tone: "" },
  ];
});

function reload() {
  void active.value.reload();
  void overview.run();
}
// la lista se actualiza casi al instante; las cifras de arriba, como mucho cada 5 s (ADR-109)
let overviewAtMs = 0;
const liveRefresh = useLiveRefresh(
  async () => {
    const refreshOverview = Date.now() - overviewAtMs >= LIVE_MIN_INTERVAL_MS;
    if (refreshOverview) overviewAtMs = Date.now();
    await Promise.all([active.value.refresh(), refreshOverview ? overview.run() : undefined]);
  },
  { isBusy: () => active.value.loading.value || active.value.moreLoading.value, minIntervalMs: 2000 },
);
watch([f.rangeSig, f.service, f.hasErrors, f.minDurationMs, f.text, f.revision, f.harness, f.prompt, f.promptVersion, grouped, mfSig, f.sort, f.order, f.searchIn], reload, { immediate: true });

const convStatus = (c: ConversationSummaryDto) => (c.errorTurns > 0 ? "error" : c.failedSpans > 0 ? "warn" : "ok");
/** barra de color a la izquierda de la fila (diseño): error y valoración baja destacan; con fallos internos, aviso */
const rowBar = (c: ConversationSummaryDto) => (convStatus(c) === "error" ? "bar-error" : ratings.value.get(c.conversationId)?.low ? "bar-low" : convStatus(c) === "warn" ? "bar-warn" : "");
const STATUS_LABEL = { get ok() { return t("conversationsPage.ok"); }, get error() { return t("conversationsPage.error"); }, get warn() { return t("conversationsPage.with_failures"); } };

// ---- columna Annotation: etiquetas humanas de las filas cargadas (se piden por lote, solo las que faltan) ----
const ratings = ref(new Map<string, { labels: number; low: boolean }>());
const feedback = ref(new Map<string, { up: number; down: number }>());
const rated = new Set<string>();
const ratingIds = computed(() => (grouped.value ? conversations.items.value.map((c) => c.conversationId) : traces.items.value.map((t) => t.traceId)));
async function loadRatings(ids: string[]) {
  const missing = ids.filter((id) => !rated.has(id));
  if (missing.length === 0) return;
  missing.forEach((id) => rated.add(id));
  try {
    const { items } = await api.getAnnotationRatings(grouped.value ? { conversationIds: missing } : { traceIds: missing });
    ratings.value = new Map([...ratings.value, ...items.map((r) => [r.id, r] as const)]);
  } catch {
    missing.forEach((id) => rated.delete(id)); // sin dato la columna muestra "–"; se reintenta en la próxima carga
  }
  // 👍/👎 de usuario final (ADR-062): carga aparte, si falla solo se omite su columna
  try {
    const { items } = await api.getFeedbackRatings(grouped.value ? { conversationIds: missing } : { traceIds: missing });
    feedback.value = new Map([...feedback.value, ...items.map((r) => [r.id, r] as const)]);
  } catch {
    /* sin dato la columna muestra "–" */
  }
}
watch([ratingIds, grouped], ([ids]) => void loadRatings(ids));
/** Tras anotar desde la vista previa, la fila seleccionada se vuelve a pedir para que la columna refleje la etiqueta nueva. */
const labelsVersion = ref(0);
function closeAnnotate() {
  annotating.value = false;
  labelsVersion.value++;
  if (selected.value) {
    rated.delete(selected.value.id);
    void loadRatings([selected.value.id]);
  }
}
watch([f.rangeSig, f.service], () => {
  rated.clear();
  ratings.value = new Map();
});

// ---- búsqueda por texto de entrada / salida (se aplica tras una pausa al teclear) ----
const search = ref(f.text.value ?? "");
watch(f.text, (v) => (search.value = v ?? ""));
let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(search, (v) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => f.setText(v ?? ""), 400);
});
onBeforeUnmount(() => clearTimeout(searchTimer));

// ---- versión del código (ADR-065): SHA completo o prefijo ----
// se elige entre los commits que han generado trazas en el rango (con cuántas), en vez de teclear el hash
const revisions = useAsync((signal) => api.listRevisions(f.resolve(), signal));
watch([f.rangeSig, f.service], () => void revisions.run(), { immediate: true });
const versionOptions = computed(() => {
  const found = revisions.data.value?.items ?? [];
  const options = [{ label: t("conversationsPage.all_versions"), value: "" }, ...found.map((r) => ({ label: `${shortRevision(r.revision)} · ${tp("conversationsPage.traces", r.traces)} · ${formatRelativeTime(r.lastSeen, Date.now())}`, value: r.revision }))];
  const current = f.revision.value;
  // un filtro que llega por la URL y no está en el rango sigue visible y se puede quitar
  if (current && !found.some((r) => r.revision.startsWith(current.toLowerCase()))) options.splice(1, 0, { label: t("conversationsPage.revision_not_in_this_range", { revision: shortRevision(current) }), value: current });
  return options;
});
const selectedVersion = computed(() => versionOptions.value.find((o) => o.value && f.revision.value && (o.value.startsWith(f.revision.value.toLowerCase()) || f.revision.value.toLowerCase().startsWith(o.value)))?.value ?? "");
// ---- harness: se elige entre los que han aparecido en las conversaciones cargadas ----
const knownHarnesses = ref(new Set<string>());
watch(() => conversations.items.value, (items) => items.forEach((c) => c.harness && knownHarnesses.value.add(c.harness)), { immediate: true });
const harnessOptions = computed(() => {
  const names = new Set(knownHarnesses.value);
  if (f.harness.value) names.add(f.harness.value); // un filtro que llega por la URL sigue visible y se puede quitar
  return [{ label: t("conversationsPage.all_harnesses"), value: "" }, ...[...names].sort().map((name) => ({ label: name, value: name }))];
});
const repo = useExperimentRepo(experimentId);

// ---- botón Filters: abre el panel con el harness y la versión del código; el número cuenta los que están activos ----
const filtersOpen = ref(Boolean(f.harness.value || f.revision.value || f.metricFilters.value.length));
const activeFilters = computed(() => [f.harness.value, f.revision.value].filter(Boolean).length + f.metricFilters.value.length);

// ---- filtros por cifras: chips «Latency > 5 s ✕» ----
const filterLabel = (m: MetricFilter) => {
  const value = fromApiValue(m.field, m.value);
  return `${t(`conversationsFilter.field_${m.field}`)} ${OPERATOR_SYMBOL[m.op]} ${m.field === "latency" ? `${value} s` : m.field === "cost" ? `$${value}` : value}`;
};
const removeMetricFilter = (i: number) => f.setMetricFilters(f.metricFilters.value.filter((_, j) => j !== i));
const searchScopeOptions = SEARCH_SCOPES.map((value) => ({ value, get label() { return t(`conversationsFilter.scope_${value}`); } }));

// ---- columnas visibles (se recuerdan en este navegador) y orden por cabecera ----
const COLUMNS_KEY = "mt.conversations.columns";
const hiddenColumns = ref<Set<OptionalColumn>>(parseHiddenColumns(localStorage.getItem(COLUMNS_KEY)));
const show = (c: OptionalColumn) => !hiddenColumns.value.has(c);
function toggleColumn(c: OptionalColumn) {
  const next = new Set(hiddenColumns.value);
  if (!next.delete(c)) next.add(c);
  hiddenColumns.value = next;
  try { localStorage.setItem(COLUMNS_KEY, JSON.stringify([...next])); } catch { /* sin almacenamiento: vale para esta sesión */ }
}
const ariaSort = (key: SortKey) => (f.sort.value !== key ? "none" : f.order.value === "asc" ? "ascending" : "descending");
const sortMark = (key: SortKey) => (f.sort.value !== key ? "" : f.order.value === "asc" ? "▲" : "▼");

// ---- Last output: la última respuesta real del asistente; Last error: la frase de la conversación (reglas fijas, sin modelo) ----
const lastOutput = (c: ConversationSummaryDto) => c.lastOutput ?? "";
const lastError = (c: ConversationSummaryDto) => { const s = conversationStory(c); return s.tone === "neutral" ? null : s; };
const isSlow = (c: ConversationSummaryDto) => c.activeMs >= SLOW_MS;

// ---- vistas rápidas (ADR-048): atajos a los filtros que más se usan ----
const SLOW_MS = 5000;
const quick = computed<"all" | "errors" | "slow">(() => (f.hasErrors.value ? "errors" : (f.minDurationMs.value ?? 0) >= SLOW_MS ? "slow" : "all"));
const quickViews = computed(() => {
  const errors = overview.data.value?.totals.errorTraces;
  return [
    { key: "all" as const, label: t("common.all"), count: null },
    { key: "errors" as const, label: t("conversationsPage.with_errors"), count: errors ?? null },
    ...(grouped.value ? [] : [{ key: "slow" as const, label: t("conversationsPage.slow_seconds_s", { seconds: SLOW_MS / 1000 }), count: null }]),
  ];
});

// ---- panel de la conversación: un clic en una fila lo abre; `?open=` lo hace enlazable y sobrevive a un reload ----
const selected = ref<{ kind: "conversation" | "trace"; id: string } | null>(null);
const openId = computed(() => (typeof route.query.open === "string" ? route.query.open : null));
watch(
  openId,
  (id) => {
    if (id && selected.value?.id !== id) selected.value = { kind: grouped.value ? "conversation" : "trace", id };
  },
  { immediate: true },
);
watch(selected, (s) => {
  if ((s?.id ?? null) !== openId.value) void router.replace({ query: { ...route.query, open: s?.id, view: s ? route.query.view : undefined, detail: s ? route.query.detail : undefined } });
});
watch([grouped, f.rangeSig, f.service, f.hasErrors, f.minDurationMs, f.text, f.revision, f.harness, f.prompt, f.promptVersion, mfSig], () => (selected.value = null));

// ---- acciones del panel: el panel avisa de qué traza (la última de la conversación, o la traza elegida) y aquí se abren los diálogos ----
const actionTraceId = ref<string | null>(null);
const annotating = ref(false);
const addingToQueue = ref(false);
const addingToDataset = ref(false);
const datasetTrace = useAsync((signal) => api.getTrace(actionTraceId.value!, signal));
const startAnnotate = (traceId: string) => {
  actionTraceId.value = traceId;
  annotating.value = true;
};
const startAddToQueue = (traceId: string) => {
  actionTraceId.value = traceId;
  addingToQueue.value = true;
};
const startAddToDataset = (traceId: string) => {
  actionTraceId.value = traceId;
  addingToDataset.value = true;
  void datasetTrace.run();
};

// ---- selección múltiple: casillas en ambas vistas; la barra abre los mismos diálogos con varias trazas (tope = el de la API, ADR-038) ----
const checked = ref(new Set<string>());
const bulkAction = ref<"dataset" | "queue" | null>(null);
const bulkIds = computed(() => [...checked.value]);
const setChecked = (id: string, on: boolean) => {
  const next = new Set(checked.value);
  if (on) {
    if (next.size < PROMOTE_BATCH_SIZE) next.add(id);
  } else next.delete(id);
  checked.value = next;
};
const pageIds = computed(() => (grouped.value ? conversations.items.value.map((c) => c.conversationId) : traces.items.value.map((x) => x.traceId)));
const allChecked = computed(() => !!pageIds.value.length && pageIds.value.every((id) => checked.value.has(id)));
const setAllChecked = (on: boolean) => {
  const next = new Set(checked.value);
  for (const id of pageIds.value) {
    if (!on) next.delete(id);
    else if (next.size < PROMOTE_BATCH_SIZE) next.add(id);
  }
  checked.value = next;
};
const clearChecked = () => (checked.value = new Set());
watch([grouped, f.rangeSig, f.service, f.hasErrors, f.minDurationMs, f.text, f.revision, f.harness, f.prompt, f.promptVersion, mfSig], clearChecked);

// ---- comparar dos trazas (M2): solo en modo Traces y con permiso técnico; `?compare=a,b` la hace enlazable ----
const { can } = usePermissions();
const comparable = computed(() => !grouped.value && checked.value.size === 2 && can("trace:read_technical"));
const compareIds = computed(() => (can("trace:read_technical") ? parseCompare(route.query.compare) : null));
const setCompare = (ids: [string, string] | null) => void router.replace({ query: { ...route.query, compare: ids?.join(",") } });
const startCompare = () => setCompare(olderFirst(bulkIds.value as [string, string], (id) => traces.items.value.find((x) => x.traceId === id)?.startTime));

const openConversation = (conversationId: string) => void router.push({ name: "conversations", params: { experimentId: experimentId.value }, query: { ...f.shared.value, group: "conversation", open: conversationId } });

const footer = computed(() => {
  const n = active.value.items.value.length;
  const count = tp(grouped.value ? "conversationsPage.count.conversation" : "conversationsPage.count.trace", n);
  return active.value.nextCursor.value ? `${count} · ${t("conversationsPage.more_available")}` : count;
});

// ---- sin resultados: qué filtros lo causan y cómo salir, en vez de un hueco en blanco ----
const hasListFilters = computed(() => Boolean(f.metricFilters.value.length || f.text.value || f.hasErrors.value || f.minDurationMs.value || f.revision.value || f.harness.value || f.prompt.value));
const noResults = computed(() => !active.value.loading.value && active.value.items.value.length === 0 && !active.value.error.value);
/** Rangos más amplios que el actual (como mucho tres), para ofrecerlos como salida. */
const widerRanges = computed(() => {
  const i = RANGE_PRESETS.findIndex((p) => p.key === f.range.value);
  const after = f.range.value === "custom" ? RANGE_PRESETS.filter((p) => p.key === "24h" || p.key === "7d" || p.key === "30d") : RANGE_PRESETS.slice(i + 1).filter((p) => p.ms >= 24 * 3_600_000);
  return after.slice(0, 3);
});
// con un rango de una semana o más vacío, lo probable es que aún no lleguen datos: la guía de conexión sale abierta
const connectOverride = ref<boolean | null>(null);
const connectOpen = computed(() => connectOverride.value ?? (f.range.value === "custom" || ["7d", "30d", "90d", "365d"].includes(f.range.value)));
</script>

<template>
  <q-page class="page">
    <PageHeader :crumbs="[{ label: 'MemTrace', to: { name: 'overview', params: { experimentId } } }, { label: 'Conversations' }]" icon="M4 5h16v11H9l-5 4z" :title="t('conversationsPage.conversations')" />

    <div class="toolbar">
      <Button size="sm" class="filters-btn" :aria-expanded="filtersOpen" data-testid="filters-toggle" @click="filtersOpen = !filtersOpen">
        <LineIcon :path="TAB_ICONS.filter" />{{ t("conversationsPage.filters") }}<Pill v-if="activeFilters" tone="accent" mono>{{ activeFilters }}</Pill>
      </Button>
      <SegmentedControl size="sm" :aria-label="t('conversationsPage.list_mode')" :options="LIST_MODES" :model-value="grouped ? 'conversation' : 'flat'" @update:model-value="f.setGroup($event as 'conversation' | 'flat')" />
      <SegmentedControl tabs class="quick-tabs" size="sm" :aria-label="t('conversationsPage.quick_views')" :options="quickViews.map((v) => ({ value: v.key, label: v.label, count: v.count ?? undefined, class: 'quick' }))" :model-value="quick" @update:model-value="f.setQuickView($event as typeof quick)" />
      <button v-if="f.prompt.value" type="button" class="prompt-filter" data-testid="prompt-filter" :title="t('conversationsPage.remove_the_prompt_filter')" @click="f.setPrompt(undefined)">
        {{ t("conversationsPage.prompt") }} <b>{{ f.prompt.value }}{{ f.promptVersion.value ? ` v${f.promptVersion.value}` : "" }}</b> ✕
      </button>
      <Select :model-value="f.searchIn.value" :options="searchScopeOptions" class="scope martia-sm--sm" :aria-label="t('conversationsFilter.search_in')" data-testid="search-scope" @update:model-value="(v: (typeof SEARCH_SCOPES)[number]) => f.setSearchIn(v)" />
      <TextInput type="search" size="sm" v-model="search" :placeholder="t('conversationsPage.search_input_output')" class="search" :aria-label="t('conversationsPage.search_input_and_output')" />
      <Button v-if="grouped" size="sm" data-testid="columns-btn">
        <LineIcon :path="TAB_ICONS.columns" />{{ t("conversationsFilter.columns") }}
        <Menu anchor="bottom left" :offset="[0, 6]" data-testid="columns-menu">
          <MenuItem v-for="c in OPTIONAL_COLUMNS" :key="c" :active="show(c)" :data-testid="`col-${c}`" @click="toggleColumn(c)">{{ show(c) ? "✓" : "  " }} {{ t(`conversationsFilter.col_${c}`) }}</MenuItem>
        </Menu>
      </Button>
      <p class="stats" :aria-label="t('conversationsPage.summary')" data-testid="stats">
        <template v-if="kpis.length">
          <span class="stats-title">{{ t("conversationsPage.stats") }}</span>
          <span v-for="k in kpis" :key="k.k" class="stat"><b :class="k.tone">{{ k.v }}</b> {{ k.k }}</span>
        </template>
        <span v-else-if="overview.error.value">{{ t("conversationsPage.could_not_load_summary") }}</span>
        <span v-else>{{ t("conversationsPage.loading_summary") }}</span>
      </p>
    </div>
    <Card v-show="filtersOpen" as="section" padding="none" block class="filters-panel" data-testid="filters-panel">
      <Select v-if="harnessOptions.length > 1" :model-value="f.harness.value ?? ''" :options="harnessOptions" class="version" :aria-label="t('conversationsPage.filter_by_harness')" data-testid="harness-filter" @update:model-value="(v: string) => f.setHarness(v)" />
      <ConversationFilterBuilder v-if="grouped" :model-value="f.metricFilters.value" @update:model-value="f.setMetricFilters" />
      <Select :model-value="selectedVersion" :options="versionOptions" :loading="revisions.loading.value" class="version" :aria-label="t('conversationsPage.filter_by_code_version')" data-testid="revision-filter" @update:model-value="(v: string) => f.setRevision(v)" />
    </Card>

    <div v-if="f.metricFilters.value.length" class="chips" data-testid="filter-chips">
      <button v-for="(m, i) in f.metricFilters.value" :key="`${m.field}:${m.op}:${m.value}`" type="button" class="prompt-filter" data-testid="filter-chip" :title="t('conversationsFilter.remove')" @click="removeMetricFilter(i)">{{ filterLabel(m) }} ✕</button>
    </div>

    <div class="body">
      <Card as="section" padding="none" block class="table-card">
        <ErrorBanner v-if="active.error.value" :error="active.error.value" @retry="reload" />
        <BulkSelectionBar v-if="checked.size" :count="checked.size" :max="PROMOTE_BATCH_SIZE" :comparable="comparable" @compare="startCompare" @dataset="bulkAction = 'dataset'" @queue="bulkAction = 'queue'" @clear="clearChecked" />

        <div class="list">
          <DataTable v-if="grouped && conversations.items.value.length" class="conversations" data-testid="conversations-table" sticky nowrap>
            <thead>
              <tr>
                <th class="col-check"><Checkbox :model-value="allChecked" :aria-label="t('bulkSelection.select_page')" data-testid="check-all" @update:model-value="setAllChecked(Boolean($event))" /></th>
                <th class="col-turns sortable" :aria-sort="ariaSort('turns')" :data-mark="sortMark('turns')" :title="t('conversationsFilter.sort_by', { column: t('conversationsFilter.field_turns') })" tabindex="0" @click="f.setSort('turns')" @keydown.enter="f.setSort('turns')">{{ t("conversationsPage.turns_col") }}</th>
                <th class="col-input">{{ t("conversationsPage.first_input") }}</th>
                <th v-if="show('output')">{{ t("conversationsPage.last_output") }}</th>
                <th v-if="show('conversation')">{{ t("conversationsPage.conversation") }}</th>
                <th v-if="show('error')">{{ t("conversationsPage.last_error") }}</th>
                <th v-if="show('activity')" class=" sortable" :aria-sort="ariaSort('recent')" :data-mark="sortMark('recent')" :title="t('conversationsFilter.sort_by', { column: t('conversationsPage.last_activity') })" tabindex="0" @click="f.setSort('recent')" @keydown.enter="f.setSort('recent')">{{ t("conversationsPage.last_activity") }}</th>
                <th v-if="show('latency')" class="num sortable" :aria-sort="ariaSort('latency')" :data-mark="sortMark('latency')" :title="t('conversationsFilter.sort_by', { column: t('conversationsPage.latency') })" tabindex="0" @click="f.setSort('latency')" @keydown.enter="f.setSort('latency')">{{ t("conversationsPage.latency") }}</th>
                <th v-if="show('tokens')" class="num sortable" :aria-sort="ariaSort('tokens')" :data-mark="sortMark('tokens')" :title="t('conversationsFilter.sort_by', { column: t('conversationsPage.tokens') })" tabindex="0" @click="f.setSort('tokens')" @keydown.enter="f.setSort('tokens')">{{ t("conversationsPage.tokens") }}</th>
                <th v-if="show('cost')" class="num sortable" :aria-sort="ariaSort('cost')" :data-mark="sortMark('cost')" :title="t('conversationsFilter.sort_by', { column: t('conversationsPage.cost') })" tabindex="0" @click="f.setSort('cost')" @keydown.enter="f.setSort('cost')">{{ t("conversationsPage.cost") }}</th>
                <th v-if="show('status')">{{ t("conversationsPage.status") }}</th>
                <th v-if="show('prompt')">{{ t("conversationsPage.prompt2") }}</th>
                <th v-if="show('harness')">{{ t("conversationsPage.harness") }}</th>
                <th v-if="show('note')" :title="t('conversationsPage.annotation')">{{ t("conversationsPage.note") }}</th>
                <th v-if="show('feedback')" :title="t('conversationsPage.user_feedback')">{{ t("conversationsPage.feedback_short") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in conversations.items.value"
                :key="c.conversationId"
                class="item"
                :class="[{ fresh: conversations.newKeys.value.has(c.conversationId), selected: selected?.id === c.conversationId }, rowBar(c)]"
                tabindex="0"
                @click="selected = { kind: 'conversation', id: c.conversationId }"
                @keydown.enter="selected = { kind: 'conversation', id: c.conversationId }"
              >
                <td class="col-check" @click.stop @keydown.enter.stop>
                  <Checkbox :model-value="checked.has(c.conversationId)" :disabled="checked.size >= PROMOTE_BATCH_SIZE && !checked.has(c.conversationId)" :aria-label="t('bulkSelection.select_row')" data-testid="row-check" @update:model-value="setChecked(c.conversationId, Boolean($event))" />
                </td>
                <td class="col-turns mono" data-testid="trace-count" :title="tp('conversationsPage.count.trace', c.turnCount)">⇆ {{ c.turnCount }}</td>
                <td class="col-input cut strong" :title="c.title ?? c.conversationId">{{ c.title ?? "–" }}</td>
                <td v-if="show('output')" class="cut muted" :title="lastOutput(c)">{{ lastOutput(c) || "–" }}</td>
                <td v-if="show('conversation')" class="cut mono muted" :title="`${c.conversationId} · ${c.serviceNames.join(', ')}`">{{ c.conversationId }}</td>
                <td v-if="show('error')" class="cut" :class="lastError(c) ? `tone-${lastError(c)!.tone}` : 'muted'" :title="lastError(c)?.text">{{ lastError(c)?.text ?? "–" }}</td>
                <td v-if="show('activity')" class="muted mono">{{ formatDateTime(c.lastActivity) }}</td>
                <td v-if="show('latency')" class="num mono"><Pill v-if="isSlow(c)" tone="error" mono>{{ formatDuration(c.activeMs) }}</Pill><template v-else>{{ formatDuration(c.activeMs) }}</template></td>
                <td v-if="show('tokens')" class="num mono">{{ c.totalTokens ? formatCount(c.totalTokens) : "–" }}</td>
                <td v-if="show('cost')" class="num mono">{{ formatCostUsd(c.costUsd) ?? "–" }}</td>
                <td v-if="show('status')"><StatusChip :tone="convStatus(c)" :label="STATUS_LABEL[convStatus(c)]" /></td>
                <td v-if="show('prompt')"><PromptChips :prompts="c.prompts" :max="1" /></td>
                <td v-if="show('harness')">
                  <span v-if="c.harness" class="harness-cell">
                    <Pill tone="info" data-testid="harness-pill">{{ c.harness }}</Pill>
                    <Pill v-if="c.permissionsDenied" tone="warn" data-testid="permissions-denied">{{ t("conversationsPage.permissions_denied", { count: c.permissionsDenied }) }}</Pill>
                  </span>
                  <template v-else>–</template>
                </td>
                <td v-if="show('note')"><AnnotationChip :rating="ratings.get(c.conversationId)" /></td>
                <td v-if="show('feedback')"><FeedbackChip :feedback="feedback.get(c.conversationId)" /></td>
              </tr>
            </tbody>
          </DataTable>
          <TraceTable
            v-else-if="!grouped && traces.items.value.length"
            :items="traces.items.value"
            :new-keys="traces.newKeys.value"
            :selected-id="selected?.kind === 'trace' ? selected.id : null"
            :ratings="ratings"
            :feedback="feedback"
            :repo="repo"
            selectable
            checkable
            :checked="checked"
            :check-max="PROMOTE_BATCH_SIZE"
            show-conversation
            show-prompts
            @check="setChecked"
            @check-all="setAllChecked"
            @select="(id: string) => (selected = { kind: 'trace', id })"
            @open-conversation="openConversation"
          />

          <div v-if="noResults && hasListFilters" class="no-match" data-testid="no-results-filtered">
            <strong>{{ f.text.value ? t("conversationsPage.no_matches_for_text_in_this", { text: f.text.value }) : t("conversationsPage.empty.filtered_title") }}</strong>
            <span>{{ t("conversationsPage.empty.filtered_hint") }}</span>
            <Button size="sm" data-testid="clear-filters" @click="f.clearListFilters">{{ t("conversationsPage.empty.clear_filters") }}</Button>
          </div>
          <template v-else-if="noResults">
            <div class="no-match" data-testid="no-results-range">
              <strong>{{ t("conversationsPage.empty.range_title") }}</strong>
              <span>{{ t("conversationsPage.empty.range_hint") }}</span>
              <div v-if="widerRanges.length" class="no-match-actions">
                <Button v-for="r in widerRanges" :key="r.key" size="sm" :data-testid="`widen-${r.key}`" @click="f.setRange(r.key)">{{ t("conversationsPage.empty.try_range", { range: t(`range.${r.key}`) }) }}</Button>
              </div>
            </div>
            <Disclosure :open="connectOpen" class="connect" @toggle="connectOverride = !connectOpen">
              <template #head>{{ t("conversationsPage.empty.not_receiving") }}</template>
              <OnboardingGuide :service-name="currentExperiment?.serviceName ?? ''" :experiment-id="experimentId" />
            </Disclosure>
          </template>
          <LoadingState v-if="active.loading.value && active.items.value.length === 0" size="md" />
        </div>

        <ErrorBanner v-if="active.moreError.value" :error="active.moreError.value" @retry="active.loadMore" />
        <div class="footer">
          <span class="count">{{ footer }}</span>
          <Button size="sm" v-if="active.nextCursor.value" :disabled="active.moreLoading.value" @click="active.loadMore">
            {{ active.moreLoading.value ? t("conversationsPage.loading") : t("conversationsPage.load_more") }}
          </Button>
        </div>
      </Card>

      <ThreadDrawer
        v-if="selected"
        :key="`${selected.kind}:${selected.id}`"
        :kind="selected.kind"
        :id="selected.id"
        :refresh-key="labelsVersion"
        @close="selected = null"
        @annotate="startAnnotate"
        @add-to-queue="startAddToQueue"
        @add-to-dataset="startAddToDataset"
      />

      <TraceCompareDrawer
        v-if="compareIds"
        :ids="compareIds"
        @close="setCompare(null)"
        @swap="setCompare([compareIds[1], compareIds[0]])"
        @annotate="startAnnotate"
        @add-to-dataset="startAddToDataset"
      />

      <template v-if="bulkAction">
        <AddToQueueModal v-if="bulkAction === 'queue'" v-bind="grouped ? { conversationIds: bulkIds } : { traceIds: bulkIds }" @close="bulkAction = null" />
        <AddToDatasetModal v-else v-bind="grouped ? { conversationIds: bulkIds } : { traceIds: bulkIds }" @close="bulkAction = null" />
      </template>

      <template v-if="actionTraceId">
        <AddToQueueModal v-if="addingToQueue" :trace-id="actionTraceId" @close="addingToQueue = false" />
        <AddToDatasetModal v-if="addingToDataset && datasetTrace.data.value" :trace-id="actionTraceId" :roots="datasetTrace.data.value.roots" @close="addingToDataset = false" />
        <Modal v-if="annotating" :title="t('conversationsPage.annotate_trace')" wide @close="closeAnnotate">
          <TraceAnnotationsPanel :trace-id="actionTraceId" :experiment-id="experimentId" :span="null" />
        </Modal>
      </template>
    </div>
  </q-page>
</template>

<style scoped>
.col-check {
  width: 32px;
  padding-right: 0;
}
.prompt-filter {
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--mt-line);
  background: var(--mt-accent-soft);
  color: var(--mt-accent-text);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.page {
  box-sizing: border-box;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  padding: 20px 24px 20px;
  font-family: var(--mt-sans);
  background: var(--mt-bg);
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  flex-shrink: 0;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--mt-line);
}
.filters-btn { gap: 6px; }
.stats {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 14px;
  margin: 0 0 0 auto;
  font-size: 12px;
  color: var(--mt-muted);
}
.stats-title {
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  font-size: 11px;
}
.stat b {
  font-size: 13px;
  font-weight: 800;
  color: var(--mt-ink);
}
.stat b.bad {
  color: var(--mt-err-ink);
}
.filters-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  padding: 10px 12px;
}
.version { width: 260px; }
.scope { width: 104px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
th.sortable { cursor: pointer; user-select: none; }
th.sortable[data-mark]:not([data-mark=""])::after { content: " " attr(data-mark); }
th.sortable:hover { color: var(--mt-text); }
.harness-cell { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.search {
  width: 220px;
}

.body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 12px;
}
.table-card {
  flex: 1;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.muted {
  color: var(--mt-muted);
}
.list {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
/* una línea por conversación: la tabla es más ancha que la tarjeta y se desplaza dentro de ella */
.conversations {
  width: max-content;
  min-width: 100%;
}
.cut {
  min-width: 140px;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.col-turns,
.col-input {
  position: sticky;
  z-index: 1;
  background: var(--mt-card);
}
.col-turns {
  left: 0;
  min-width: 64px;
}
.col-input {
  left: 64px;
  min-width: 220px;
  max-width: 260px;
}
th.col-turns,
th.col-input {
  /* mismo fondo que `.martia-table th`: el de las celdas fijas lo pisaría */
  background: color-mix(in srgb, var(--martia-chip) 70%, var(--martia-card));
  z-index: 2;
}
.item:hover .col-turns,
.item:hover .col-input,
.item:focus-visible .col-turns,
.item:focus-visible .col-input {
  background: var(--mt-soft-2);
}
.item.selected .col-turns,
.item.selected .col-input {
  background: var(--mt-accent-tint);
}

.num {
  text-align: right;
}
.mono {
  font-size: 12px;
  font-weight: 400;
}
.item {
  cursor: pointer;
}
.item:hover,
.item:focus-visible {
  background: var(--mt-soft-2);
  outline: none;
}
.item.selected {
  background: var(--mt-accent-tint);
  box-shadow: inset 3px 0 0 var(--mt-accent);
}
.item.bar-error { box-shadow: inset 3px 0 0 var(--mt-err); }
.item.bar-low { box-shadow: inset 3px 0 0 var(--mt-highlight); }
.item.bar-warn { box-shadow: inset 3px 0 0 var(--mt-warn); }
.item.fresh {
  animation: fade-new 3s ease-out;
}
.tone-error {
  color: var(--mt-err-ink);
}
.tone-warn {
  color: var(--mt-warn-ink);
}
.no-match {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 48px 24px 32px;
  text-align: center;
  color: var(--mt-muted);
}
.no-match strong {
  color: var(--mt-ink);
  font-size: 15px;
}
.no-match-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}
.connect {
  border-top: 1px solid var(--mt-line);
}
.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 40px;
  padding: 0 16px;
  background: var(--mt-soft);
  border-top: 1px solid var(--mt-line);
  flex-shrink: 0;
}
.count {
  font-size: 12px;
  color: var(--mt-muted);
}

@keyframes fade-new {
  from { background: var(--mt-accent-soft); }
}
@media (prefers-reduced-motion: reduce) {
  .item.fresh { animation: none; background: var(--mt-accent-tint); }
}

/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .views-row { flex-wrap: wrap; gap: 8px 12px; } .version { width: 100%; } .search { width: 100%; margin: 0 0 6px; }
}
</style>
