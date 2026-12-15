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
import ConversationPreview from "../components/ConversationPreview.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import AnnotationChip from "../components/AnnotationChip.vue";
import FeedbackChip from "../components/FeedbackChip.vue";
import AddToDatasetModal from "../components/AddToDatasetModal.vue";
import AddToQueueModal from "../components/AddToQueueModal.vue";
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
import { usePagedList } from "../composables/usePagedList";
import { useTraceApi } from "../composables/useTraceApi";
import { useExperimentRepo } from "../composables/useExperimentRepo";
import DataTable from "../components/DataTable.vue";
import LoadingState from "../components/LoadingState.vue";
import Card from "../components/Card.vue";
import SegmentedControl from "../components/SegmentedControl.vue";
import Button from "../components/Button.vue";
import Disclosure from "../components/Disclosure.vue";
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

// Ungrouped (default): all traces. Grouped: one row per conversation.
const traces = usePagedList<TraceSummaryDto>({
  key: (t) => t.traceId,
  load: (cursor, signal) => api.listTraces({ ...f.resolve(), service: f.service.value, hasErrors: f.hasErrors.value || undefined, minDurationMs: f.minDurationMs.value, text: f.text.value, revision: f.revision.value, promptName: f.prompt.value, promptVersion: f.promptVersion.value, limit: PAGE_SIZE, cursor }, signal),
  merge: mergeLatestTraces,
  onLoaded: () => liveRefresh.touch(),
});
const conversations = usePagedList<ConversationSummaryDto>({
  key: (c) => c.conversationId,
  load: (cursor, signal) => api.listConversations({ ...f.resolve(), service: f.service.value, hasErrors: f.hasErrors.value || undefined, text: f.text.value, revision: f.revision.value, harness: f.harness.value, promptName: f.prompt.value, promptVersion: f.promptVersion.value, limit: PAGE_SIZE, cursor }, signal),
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
const liveRefresh = useLiveRefresh(
  async () => {
    await Promise.all([active.value.refresh(), overview.run()]);
  },
  { isBusy: () => active.value.loading.value || active.value.moreLoading.value },
);
watch([f.rangeSig, f.service, f.hasErrors, f.minDurationMs, f.text, f.revision, f.harness, f.prompt, f.promptVersion, grouped], reload, { immediate: true });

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
function closeAnnotate() {
  annotating.value = false;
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

// ---- vista previa: un clic selecciona, doble clic o Enter abre el detalle ----
const selected = ref<{ kind: "conversation" | "trace"; id: string } | null>(null);
watch([grouped, f.rangeSig, f.service, f.hasErrors, f.minDurationMs, f.text, f.revision, f.harness, f.prompt, f.promptVersion], () => (selected.value = null));
const transcript = useAsync((signal) => api.getTranscript(selected.value!.id, signal));
watch(selected, (s) => {
  if (s?.kind === "conversation") void transcript.run();
});
const selectedConversation = computed(() => (selected.value?.kind === "conversation" ? conversations.items.value.find((c) => c.conversationId === selected.value!.id) ?? null : null));
const selectedTrace = computed(() => (selected.value?.kind === "trace" ? traces.items.value.find((t) => t.traceId === selected.value!.id) ?? null : null));
const preview = computed(() => {
  const c = selectedConversation.value;
  if (c) {
    const turns = transcript.data.value?.turns ?? [];
    const messages = turns.flatMap((t) => [
      ...(t.user ? [{ role: "user" as const, text: t.user }] : []),
      ...(t.assistant ? [{ role: "assistant" as const, text: t.assistant, traceId: t.traceId }] : []),
    ]);
    return {
      title: c.title ?? c.conversationId,
      subtitle: `${c.conversationId} · ${c.serviceNames.join(", ")} · ${formatDateTime(c.lastActivity)}`,
      stats: [
        { k: t("conversationsPage.turns2"), v: String(c.turnCount) },
        { k: t("conversationsPage.active_time2"), v: formatDuration(c.activeMs) },
        { k: t("conversationsPage.cost2"), v: formatCostUsd(c.costUsd) ?? "–" },
      ],
      messages,
      loading: transcript.loading.value && !transcript.data.value,
      emptyHint: transcript.data.value && !transcript.data.value.contentCaptured ? t("conversationsPage.the_agent_did_not_capture_message") : undefined,
    };
  }
  const trace = selectedTrace.value;
  if (trace) {
    return {
      title: trace.rootSpanName,
      subtitle: trace.traceId,
      stats: [
        { k: t("conversationsPage.duration"), v: formatDuration(trace.durationMs) },
        { k: t("conversationsPage.tokens2"), v: trace.totalTokens ? formatCount(trace.totalTokens) : "–" },
        { k: t("conversationsPage.spans"), v: formatCount(trace.spanCount) },
      ],
      messages: [...(trace.input ? [{ role: "user" as const, text: trace.input }] : []), ...(trace.output ? [{ role: "assistant" as const, text: trace.output, traceId: trace.traceId }] : [])],
      loading: false,
      emptyHint: undefined,
    };
  }
  return null;
});
// ---- acciones de la vista previa: actúan sobre la traza seleccionada o, en una conversación, sobre su último turno ----
const actionTraceId = computed(() => (selected.value?.kind === "trace" ? selected.value.id : transcript.data.value?.turns.at(-1)?.traceId ?? null));
const annotating = ref(false);
const addingToQueue = ref(false);
const addingToDataset = ref(false);
const datasetTrace = useAsync((signal) => api.getTrace(actionTraceId.value!, signal));
const startAddToDataset = () => {
  addingToDataset.value = true;
  void datasetTrace.run();
};
const openSelected = () => {
  if (!selected.value) return;
  if (selected.value.kind === "conversation") openConversation(selected.value.id);
  else openTrace(selected.value.id);
};

const openTrace = (traceId: string) => void router.push({ name: "trace", params: { experimentId: experimentId.value, traceId }, query: f.shared.value });
const openConversation = (conversationId: string) => void router.push({ name: "conversation", params: { experimentId: experimentId.value, conversationId }, query: f.shared.value });

const footer = computed(() => {
  const n = active.value.items.value.length;
  const count = tp(grouped.value ? "conversationsPage.count.conversation" : "conversationsPage.count.trace", n);
  return active.value.nextCursor.value ? `${count} · ${t("conversationsPage.more_available")}` : count;
});

// ---- sin resultados: qué filtros lo causan y cómo salir, en vez de un hueco en blanco ----
const hasListFilters = computed(() => Boolean(f.text.value || f.hasErrors.value || f.minDurationMs.value || f.revision.value || f.harness.value || f.prompt.value));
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

    <Card as="section" padding="none" block class="kpis" :aria-label="t('conversationsPage.summary')">
      <template v-if="kpis.length">
        <div v-for="(k, i) in kpis" :key="k.k" class="kpi" :class="{ first: i === 0 }">
          <span class="kpi-k">{{ k.k }}</span>
          <span class="kpi-v" :class="k.tone">{{ k.v }}</span>
        </div>
      </template>
      <div v-else-if="overview.error.value" class="kpi-msg">{{ t("conversationsPage.could_not_load_summary") }}</div>
      <div v-else class="kpi-msg">{{ t("conversationsPage.loading_summary") }}</div>
    </Card>

    <div class="views-row">
      <SegmentedControl size="sm" :aria-label="t('conversationsPage.list_mode')" :options="LIST_MODES" :model-value="grouped ? 'conversation' : 'flat'" @update:model-value="f.setGroup($event as 'conversation' | 'flat')" />
      <SegmentedControl tabs class="quick-tabs" size="sm" :aria-label="t('conversationsPage.quick_views')" :options="quickViews.map((v) => ({ value: v.key, label: v.label, count: v.count ?? undefined, class: 'quick' }))" :model-value="quick" @update:model-value="f.setQuickView($event as typeof quick)" />
      <button v-if="f.prompt.value" type="button" class="prompt-filter" data-testid="prompt-filter" :title="t('conversationsPage.remove_the_prompt_filter')" @click="f.setPrompt(undefined)">
        {{ t("conversationsPage.prompt") }} <b>{{ f.prompt.value }}{{ f.promptVersion.value ? ` v${f.promptVersion.value}` : "" }}</b> ✕
      </button>
      <Select v-if="harnessOptions.length > 1" :model-value="f.harness.value ?? ''" :options="harnessOptions" class="version" :aria-label="t('conversationsPage.filter_by_harness')" data-testid="harness-filter" @update:model-value="(v: string) => f.setHarness(v)" />
      <Select :model-value="selectedVersion" :options="versionOptions" :loading="revisions.loading.value" class="version" :aria-label="t('conversationsPage.filter_by_code_version')" data-testid="revision-filter" @update:model-value="(v: string) => f.setRevision(v)" />
      <TextInput type="search" v-model="search" :placeholder="t('conversationsPage.search_input_output')" class="search" :aria-label="t('conversationsPage.search_input_and_output')" />
    </div>

    <div class="body">
      <Card as="section" padding="none" block class="table-card">
        <ErrorBanner v-if="active.error.value" :error="active.error.value" @retry="reload" />

        <div class="list">
          <DataTable v-if="grouped && conversations.items.value.length" class="conversations" sticky nowrap>
            <thead>
              <tr><th>{{ t("conversationsPage.conversation") }}</th><th>{{ t("conversationsPage.prompt2") }}</th><th>{{ t("conversationsPage.harness") }}</th><th>{{ t("conversationsPage.last_activity") }}</th><th class="num">{{ t("conversationsPage.active_time") }}</th><th class="num">{{ t("conversationsPage.tokens") }}</th><th class="num">{{ t("conversationsPage.cost") }}</th><th>{{ t("conversationsPage.status") }}</th><th>{{ t("conversationsPage.annotation") }}</th><th>{{ t("conversationsPage.user_feedback") }}</th></tr>
            </thead>
            <tbody>
              <template v-for="c in conversations.items.value" :key="c.conversationId">
              <tr
                class="item"
                :class="[{ fresh: conversations.newKeys.value.has(c.conversationId), selected: selected?.id === c.conversationId }, rowBar(c)]"
                tabindex="0"
                @click="selected = { kind: 'conversation', id: c.conversationId }"
                @dblclick="openConversation(c.conversationId)"
                @keydown.enter="openConversation(c.conversationId)"
              >
                <td class="name-cell">
                  <span class="name-row">
                    <span class="name" :class="{ mono: !c.title }" :title="c.title ?? c.conversationId">{{ c.title ?? c.conversationId }}</span>
                    <Pill data-testid="trace-count">{{ tp("conversationsPage.count.trace", c.turnCount) }}</Pill>
                  </span>
                  <span class="sub"><span v-if="c.title" class="mono">{{ c.conversationId }} · </span>{{ c.serviceNames.join(", ") }}</span>
                  <span class="story" :class="`story-${conversationStory(c).tone}`" :title="conversationStory(c).text">{{ conversationStory(c).text }}</span>
                </td>
                <td><PromptChips :prompts="c.prompts" :max="2" /></td>
                <td>
                  <span v-if="c.harness" class="harness-cell">
                    <Pill tone="info" data-testid="harness-pill">{{ c.harness }}</Pill>
                    <Pill v-if="c.permissionsDenied" tone="warn" data-testid="permissions-denied">{{ t("conversationsPage.permissions_denied", { count: c.permissionsDenied }) }}</Pill>
                  </span>
                  <span v-else class="muted">–</span>
                </td>
                <td class="muted mono">{{ formatDateTime(c.lastActivity) }}</td>
                <td class="num mono">{{ formatDuration(c.activeMs) }}</td>
                <td class="num mono">{{ c.totalTokens ? formatCount(c.totalTokens) : "–" }}</td>
                <td class="num mono">{{ formatCostUsd(c.costUsd) ?? "–" }}</td>
                <td><StatusChip :tone="convStatus(c)" :label="STATUS_LABEL[convStatus(c)]" /></td>
                <td><AnnotationChip :rating="ratings.get(c.conversationId)" /></td>
                <td><FeedbackChip :feedback="feedback.get(c.conversationId)" /></td>
              </tr>
              <!-- hojas bajo la fila: la conversación agrupa varias trazas -->
              <tr v-if="c.turnCount > 1" class="stack" aria-hidden="true">
                <td colspan="10"><span class="sheet" /><span class="sheet" /></td>
              </tr>
              </template>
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
            show-conversation
            show-prompts
            @select="(id: string) => (selected = { kind: 'trace', id })"
            @open="openTrace"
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

      <ConversationPreview
        v-if="preview"
        :title="preview.title"
        :subtitle="preview.subtitle"
        :stats="preview.stats"
        :messages="preview.messages"
        :loading="preview.loading"
        :empty-hint="preview.emptyHint"
        show-actions
        :actions-disabled="!actionTraceId"
        :actions-hint="selected?.kind === 'conversation' ? 'Acts on the latest turn of the conversation' : undefined"
        @open="openSelected"
        @close="selected = null"
        @annotate="annotating = true"
        @add-to-queue="addingToQueue = true"
        @add-to-dataset="startAddToDataset"
      />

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
.kpis {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  flex-shrink: 0;
}
.kpi {
  padding: 10px 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-left: 1px solid var(--mt-line-2);
}
.kpi.first {
  border-left: 0;
}
.kpi-k {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--mt-muted);
}
.kpi-v {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.03em;
}
.kpi-v.bad {
  color: var(--mt-err-ink);
}
.kpi-msg {
  grid-column: 1 / -1;
  padding: 12px 16px;
  color: var(--mt-muted);
}
.views-row {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--mt-line);
}
.views-row .mt-segmented {
  margin-bottom: 6px;
}
.version { width: 260px; }
.harness-cell { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.search {
  margin: 0 0 6px auto;
  width: 280px;
}
.quick-tabs {
  align-self: flex-end;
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
  overflow-y: auto;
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
.stack td {
  padding: 0 0 6px;
  height: auto;
  background: transparent;
}
.sheet {
  display: block;
  height: 4px;
  margin: 0 10px;
  border: 1px solid var(--mt-line);
  border-top: 0;
  border-radius: 0 0 6px 6px;
  background: var(--mt-soft);
}
.sheet + .sheet {
  margin: 0 20px;
}
.name-cell {
  max-width: 380px;
}
.name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.name-row .name {
  min-width: 0;
}
.name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 700;
  font-size: 13px;
}
.name.mono {
  font-size: 12.5px;
}
.sub {
  display: block;
  font-size: 11.5px;
  color: var(--mt-faint);
}
.story {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  color: var(--mt-muted);
}
.story-error {
  color: var(--mt-err-ink);
}
.story-warn {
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
