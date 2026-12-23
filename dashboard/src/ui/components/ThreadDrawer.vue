<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { formatCostUsd, formatCount, formatDateTime, formatDuration } from "@/domain/format";
import { promptsUsedBy } from "@/domain/prompt-playground";
import { businessTitle, drawerMode, type DrawerView } from "@/domain/thread-drawer";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { usePermissions } from "../composables/usePermissions";
import { useExperimentRepo } from "../composables/useExperimentRepo";
import { useLiveRefresh } from "../composables/useLiveRefresh";
import { usePromptApi } from "../composables/usePromptApi";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Card from "./Card.vue";
import CommitLink from "./CommitLink.vue";
import ErrorBanner from "./ErrorBanner.vue";
import LoadingState from "./LoadingState.vue";
import Pill from "./Pill.vue";
import PromptChips from "./PromptChips.vue";
import SegmentedControl from "./SegmentedControl.vue";
import ThreadBusinessPane from "./ThreadBusinessPane.vue";
import ThreadTechnicalPane from "./ThreadTechnicalPane.vue";
import TraceFeedbackStrip from "./TraceFeedbackStrip.vue";
import TraceSummaryPanel from "./TraceSummaryPanel.vue";
import { PhChatsCircle, PhCoins, PhCopy, PhCurrencyCircleDollar, PhDatabase, PhListPlus, PhPackage, PhPencilSimple, PhProhibit, PhTimer, PhTreeStructure, PhWarningCircle, PhX } from "@phosphor-icons/vue";
import { t, tp } from "../i18n";

/**
 * Panel de una conversación (o de una traza suelta) sobre la lista de Conversations: todo lo necesario para leerla sin
 * cambiar de pantalla. Un thread es una traza de la conversación.
 *  - 1 thread: se elige la vista (Technical / Business).
 *  - Varios threads: siempre la conversación completa; la vista sí se elige.
 * La vista viaja en la URL (`?view=`). Las acciones (anotar, cola, dataset) se avisan a la
 * página, que es quien abre los diálogos.
 */
const props = defineProps<{ kind: "conversation" | "trace"; id: string; /** súbelo al cerrar el diálogo de anotar para recargar etiquetas y resumen */ refreshKey?: number }>();
const emit = defineEmits<{ close: []; annotate: [traceId: string]; addToQueue: [traceId: string]; addToDataset: [traceId: string] }>();

const api = useTraceApi();
const route = useRoute();
const router = useRouter();
const f = useFilters();
const { can } = usePermissions();
const experimentId = computed(() => route.params.experimentId as string);

// ---- datos: una conversación trae su resumen y el árbol de sus threads; una traza, solo su árbol ----
const detail = useAsync((signal) => api.getConversation(props.id, { limit: 1 }, signal));
const tree = useAsync((signal) => api.getConversationTree(props.id, { limit: 100 }, signal));
// la respuesta final también viene en la transcripción: rellena el hueco cuando los spans no la traen
const transcript = useAsync((signal) => api.getTranscript(props.id, signal));
const replies = computed(() => Object.fromEntries((transcript.data.value?.turns ?? []).filter((x) => x.assistant).map((x) => [x.traceId, x.assistant as string])));
const single = useAsync((signal) => api.getTrace(props.id, signal));
function load() {
  if (props.kind === "conversation") {
    void detail.run();
    void tree.run();
    void transcript.run();
  } else void single.run();
}
watch(() => [props.kind, props.id] as const, load, { immediate: true });

const conversation = computed(() => (props.kind === "conversation" ? detail.data.value : null));
const turns = computed(() => (props.kind === "conversation" ? tree.data.value?.items ?? [] : single.data.value ? [single.data.value] : []));
const loading = computed(() => (props.kind === "conversation" ? detail.loading.value || tree.loading.value : single.loading.value));
const error = computed(() => (props.kind === "conversation" ? detail.error.value ?? tree.error.value : single.error.value));
const ready = computed(() => (props.kind === "conversation" ? Boolean(conversation.value) && Boolean(tree.data.value) : Boolean(single.data.value)));

// Una traza en curso aún no ha exportado su span raíz (es el último en llegar): sus spans salen huérfanos. Mientras
// pasa (y es reciente) el panel se actualiza solo; cuando llega el raíz, deja de refrescar.
const IN_PROGRESS_WINDOW_MS = 5 * 60_000;
const hasOrphans = computed(() => turns.value.some((x) => x.roots.some((r) => r.orphan)));
const inProgress = computed(() => turns.value.some((x) => x.roots.some((r) => r.orphan) && Date.now() - Date.parse(x.startTime) < IN_PROGRESS_WINDOW_MS));
const truncated = computed(() => turns.value.some((x) => x.truncated));
useLiveRefresh(() => load(), { active: () => inProgress.value, isBusy: () => loading.value });

// ---- vista ----
const mode = computed(() =>
  drawerMode({
    threadCount: conversation.value ? Math.max(conversation.value.turnCount, turns.value.length) : turns.value.length,
    canTechnical: can("trace:read_technical"),
    view: typeof route.query.view === "string" ? route.query.view : null,
  }),
);
const setQuery = (patch: Record<string, string>) => void router.replace({ query: { ...route.query, ...patch } });
const VIEW_LABEL: Record<DrawerView, () => string> = { technical: () => t("threadDrawer.technical"), business: () => t("threadDrawer.business") };
const viewOptions = computed(() => mode.value.views.map((value) => ({ value, label: VIEW_LABEL[value](), testid: `view-${value}` })));

// ---- cabecera ----
// resumen compacto (una línea): icono + valor; fallos, sandboxes y permisos denegados solo si son > 0
/** Iconos de las métricas de la cabecera (Phosphor); `Stat.icon` es la clave. */
const STAT_ICONS: Record<string, unknown> = { forum: PhChatsCircle, timer: PhTimer, toll: PhCoins, payments: PhCurrencyCircleDollar, error_outline: PhWarningCircle, inventory_2: PhPackage, block: PhProhibit, account_tree: PhTreeStructure };
interface Stat { icon: string; label: string; value: string; bad?: boolean }
const stats = computed<Stat[]>(() => {
  const c = conversation.value;
  if (c) {
    return [
      { icon: "forum", label: t("threadDrawer.threads"), value: formatCount(c.turnCount) },
      { icon: "timer", label: t("threadDrawer.latency"), value: formatDuration(c.activeMs) },
      { icon: "toll", label: t("threadDrawer.tokens"), value: c.totalTokens ? formatCount(c.totalTokens) : "–" },
      { icon: "payments", label: t("threadDrawer.cost"), value: formatCostUsd(c.costUsd) ?? "–" },
      ...(c.failedSpans > 0 ? [{ icon: "error_outline", label: t("threadDrawer.failed_spans"), value: formatCount(c.failedSpans), bad: true }] : []),
      ...(c.harness && c.sandboxCount > 0 ? [{ icon: "inventory_2", label: t("threadDrawer.sandboxes"), value: formatCount(c.sandboxCount) }] : []),
      ...(c.harness && c.permissionsDenied > 0 ? [{ icon: "block", label: t("threadDrawer.permissions_denied"), value: formatCount(c.permissionsDenied), bad: true }] : []),
    ];
  }
  const x = single.data.value;
  return x
    ? [
        { icon: "timer", label: t("threadDrawer.latency"), value: formatDuration(x.durationMs) },
        { icon: "toll", label: t("threadDrawer.tokens"), value: x.totalTokens ? formatCount(x.totalTokens) : "–" },
        { icon: "payments", label: t("threadDrawer.cost"), value: formatCostUsd(x.totalCostUsd || null) ?? "–" },
        { icon: "account_tree", label: t("threadDrawer.spans"), value: formatCount(x.spanCount) },
        ...(x.errorCount > 0 ? [{ icon: "error_outline", label: t("threadDrawer.failed_spans"), value: formatCount(x.errorCount), bad: true }] : []),
      ]
    : [];
});
const subtitle = computed(() => {
  const c = conversation.value;
  if (c) return `${c.serviceNames.join(", ")} · ${formatDateTime(c.startTime)} · ${tp("threadDrawer.threadCount", c.turnCount)}`;
  return single.data.value ? formatDateTime(single.data.value.startTime) : "";
});

// ---- cabecera de negocio: título legible, sin ids ni métricas ----
const business = computed(() => mode.value.view === "business");
const title = computed(() => businessTitle(turns.value) ?? (props.kind === "conversation" ? t("threadDrawer.conversation") : t("threadDrawer.thread")));
const failed = computed(() => turns.value.some((x) => x.errorCount > 0));
const friendlySubtitle = computed(() => {
  const c = conversation.value;
  const n = tp("threadBusiness.questionCount", c ? c.turnCount : turns.value.length);
  if (c) return `${c.serviceNames.join(", ")} · ${formatDateTime(c.startTime)} · ${n}`;
  return single.data.value ? `${formatDateTime(single.data.value.startTime)} · ${n}` : "";
});

// ---- acciones: actúan sobre el último thread (en una conversación) o sobre la traza ----
const actionTraceId = computed(() => turns.value.at(-1)?.traceId ?? (props.kind === "trace" ? props.id : null));
const copyId = () => void navigator.clipboard?.writeText(props.id);
const lastTurn = computed(() => turns.value.at(-1) ?? null);
const repo = useExperimentRepo(experimentId);
const promptsUsed = computed(() => (lastTurn.value ? promptsUsedBy(lastTurn.value.roots) : []));

// ---- probar otra versión del prompt con este mismo mensaje (ADR-071) o arreglar un fallo con un cambio de prompt (ADR-072) ----
const promptApi = usePromptApi();
const replayProblem = ref<string | null>(null);
async function openPromptFor(tab: "try" | "fix") {
  const used = promptsUsed.value[0];
  if (!used || !actionTraceId.value) return;
  replayProblem.value = null;
  try {
    const found = (await promptApi.listForAgent(experimentId.value, true)).find((p) => p.name === used.name);
    if (!found) {
      replayProblem.value = t("threadDrawer.prompt_not_in_agent", { name: used.name });
      return;
    }
    await router.push({ name: "prompt", params: { experimentId: experimentId.value, promptId: found.id }, query: { tab, trace: actionTraceId.value } });
  } catch (error) {
    replayProblem.value = error instanceof Error ? error.message : t("threadDrawer.could_not_open_prompt");
  }
}

// ---- se superpone a la página: Esc cierra; el ancho se puede cambiar arrastrando el borde izquierdo hasta ocupar toda la ventana, y se recuerda ----
// cierre animado: se marca `closing`, se espera a que el panel salga y entonces se avisa; con "reducir movimiento" es al instante
const CLOSE_MS = 200;
const closing = ref(false);
let closeTimer: ReturnType<typeof setTimeout> | undefined;
function requestClose() {
  if (closing.value) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return emit("close");
  closing.value = true;
  closeTimer = setTimeout(() => emit("close"), CLOSE_MS);
}
const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
onMounted(() => window.addEventListener("keydown", onKey));
const DEFAULT_WIDTH = 880;
const MIN_WIDTH = 560;
const STORAGE_KEY = "mt.thread-drawer.width";
const maxWidth = () => Math.max(MIN_WIDTH, window.innerWidth);
const clampWidth = (w: number) => Math.min(Math.max(Math.round(w), MIN_WIDTH), maxWidth());
const stored = (() => {
  try {
    const n = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(n) && n > 0 ? clampWidth(n) : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
})();
const width = ref(stored);
const dragging = ref(false);
function remember() {
  try {
    localStorage.setItem(STORAGE_KEY, String(width.value));
  } catch {
    /* private mode: the width just is not remembered */
  }
}
let startX = 0;
let startWidth = 0;
const onMove = (e: PointerEvent) => (width.value = clampWidth(startWidth + (startX - e.clientX)));
function stopDrag() {
  if (!dragging.value) return;
  dragging.value = false;
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", stopDrag);
  remember();
}
function startDrag(e: PointerEvent) {
  startX = e.clientX;
  startWidth = width.value;
  dragging.value = true;
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", stopDrag);
}
function nudge(delta: number) {
  width.value = clampWidth(width.value + delta);
  remember();
}
function reset() {
  width.value = DEFAULT_WIDTH;
  remember();
}
onBeforeUnmount(() => {
  stopDrag();
  clearTimeout(closeTimer);
  window.removeEventListener("keydown", onKey);
});
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" :class="{ closing }" data-testid="drawer-backdrop" @click="requestClose" />
    <Card as="aside" padding="none" block class="drawer" :class="{ dragging, closing }" :style="{ width: `${width}px` }" :aria-label="t('threadDrawer.panel')" data-testid="thread-drawer">
      <div
        class="resize"
        role="separator"
        aria-orientation="vertical"
        :aria-label="t('threadDrawer.resize')"
        :aria-valuenow="width"
        :aria-valuemin="MIN_WIDTH"
        tabindex="0"
        :title="t('threadDrawer.resize_hint')"
        data-testid="drawer-resize"
        @pointerdown.prevent="startDrag"
        @dblclick="reset"
        @keydown.left.prevent="nudge(40)"
        @keydown.right.prevent="nudge(-40)"
      />

      <header class="bar">
        <div v-if="business && ready" class="heading" data-testid="drawer-heading">
          <h2 class="title" :title="title">{{ title }}</h2>
          <span class="sub">{{ friendlySubtitle }}</span>
        </div>
        <template v-else>
        <span class="label">{{ kind === "conversation" ? t("threadDrawer.conversation") : t("threadDrawer.thread") }}</span>
        <span class="id mono" :title="id">{{ id }}</span>
        <Button variant="link" size="sm" data-testid="drawer-copy-id" @click="copyId"><PhCopy :size="15" aria-hidden="true" />{{ t("threadDrawer.copy_id") }}</Button>
        </template>
        <span class="grow" />
        <Pill v-if="business && ready" :tone="failed ? 'error' : 'ok'" data-testid="drawer-status">{{ t(failed ? "threadBusiness.with_errors" : "threadBusiness.no_issues") }}</Pill>
        <SegmentedControl v-if="business && mode.views.length > 1" size="sm" :aria-label="t('threadDrawer.view')" :options="viewOptions" :model-value="mode.view" @update:model-value="setQuery({ view: $event as string })" />
        <Button variant="primary" size="sm" data-testid="drawer-annotate" :disabled="!actionTraceId" @click="actionTraceId && emit('annotate', actionTraceId)"><PhPencilSimple :size="16" aria-hidden="true" />{{ t("threadDrawer.annotate") }}</Button>
        <Button size="sm" data-testid="drawer-add-to-queue" :disabled="!actionTraceId" @click="actionTraceId && emit('addToQueue', actionTraceId)"><PhListPlus :size="16" aria-hidden="true" />{{ t("threadDrawer.add_to_queue") }}</Button>
        <Button v-if="mode.view === 'technical' && promptsUsed.length" size="sm" data-testid="drawer-replay" :title="t('threadDrawer.replay_hint', { name: promptsUsed[0]!.name, version: promptsUsed[0]!.version })" @click="openPromptFor('try')">{{ t("threadDrawer.try_another_prompt_version") }}</Button>
        <Button v-if="mode.view === 'technical' && promptsUsed.length && (lastTurn?.errorCount ?? 0) > 0" size="sm" data-testid="drawer-fix" :title="t('threadDrawer.fix_hint', { name: promptsUsed[0]!.name })" @click="openPromptFor('fix')">{{ t("threadDrawer.fix_with_a_prompt_change") }}</Button>
        <Button v-if="mode.view === 'technical'" size="sm" data-testid="drawer-add-to-dataset" :disabled="!actionTraceId" @click="actionTraceId && emit('addToDataset', actionTraceId)"><PhDatabase :size="16" aria-hidden="true" />{{ t("threadDrawer.add_to_dataset") }}</Button>
        <Button variant="icon" size="sm" :aria-label="t('threadDrawer.close')" data-testid="drawer-close" @click="requestClose"><PhX :size="18" aria-hidden="true" /></Button>
      </header>

      <ErrorBanner v-if="error" :error="error" @retry="load" />
      <LoadingState v-else-if="!ready || (loading && !turns.length)" size="lg" fill />
      <template v-else>
        <div v-if="!business" class="controls">
          <div v-if="mode.views.length > 1" class="control">
            <span class="k">{{ t("threadDrawer.view") }}</span>
            <SegmentedControl size="sm" :aria-label="t('threadDrawer.view')" :options="viewOptions" :model-value="mode.view" @update:model-value="setQuery({ view: $event as string })" />
          </div>
          <div v-if="mode.view === 'technical' && (promptsUsed.length || lastTurn?.revision)" class="used">
            <PromptChips :prompts="promptsUsed" />
            <span v-if="lastTurn?.revision" class="commit" data-testid="trace-revision"><span class="k">{{ t("threadDrawer.commit") }}</span><CommitLink :revision="lastTurn.revision" :repo="repo" /></span>
          </div>
          <TraceSummaryPanel v-if="actionTraceId" :trace-id="actionTraceId" :refresh-key="refreshKey" @annotate="emit('annotate', actionTraceId)" @add-to-queue="emit('addToQueue', actionTraceId)" />
          <span class="grow" />
          <span class="sub">{{ subtitle }}</span>
          <div class="stats">
            <span v-for="s in stats" :key="s.label" class="stat" :class="{ bad: s.bad }" :title="s.label" :aria-label="`${s.label}: ${s.value}`"><component :is="STAT_ICONS[s.icon]" :size="16" aria-hidden="true" /><span class="v mono">{{ s.value }}</span></span>
          </div>
        </div>

        <p v-if="replayProblem" class="notice bad" role="alert" data-testid="replay-problem">{{ replayProblem }}</p>
        <p v-if="truncated" class="notice warn">{{ t("threadDrawer.truncated") }}</p>
        <p v-if="hasOrphans" class="notice warn">{{ inProgress ? t("threadDrawer.in_progress") : t("threadDrawer.orphans") }}</p>
        <div v-if="actionTraceId && !business" class="extras">
          <TraceFeedbackStrip :trace-id="actionTraceId" :refresh-key="refreshKey" />
        </div>

        <ThreadTechnicalPane v-if="mode.view === 'technical'" :turns="turns" :multi="mode.multi" />
        <ThreadBusinessPane v-else :turns="turns" :replies="replies" :multi="mode.multi" />
      </template>
    </Card>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 990;
  background: var(--martia-overlay);
  animation: backdrop-in 0.2s ease-out;
}
.backdrop.closing {
  animation: backdrop-out 0.2s ease-in forwards;
}
.drawer {
  animation: drawer-in 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 991;
  max-width: 100vw;
  border-radius: 0;
  box-shadow: var(--mt-shadow-float);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.drawer.closing {
  animation: drawer-out 0.2s ease-in forwards;
}
@keyframes drawer-in { from { transform: translateX(100%); } }
@keyframes drawer-out { to { transform: translateX(100%); } }
@keyframes backdrop-in { from { opacity: 0; } }
@keyframes backdrop-out { to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .backdrop, .drawer { animation: none; }
}
.resize {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  width: 6px;
  cursor: col-resize;
  touch-action: none;
}
.resize:hover,
.resize:focus-visible,
.dragging .resize {
  background: var(--mt-accent-soft);
  outline: none;
}
.dragging {
  user-select: none;
}
.bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px 10px 16px;
  border-bottom: 1px solid var(--mt-line);
}
.heading {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.title {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--mt-fs-lg);
  font-weight: 800;
  line-height: 1.4;
}
.label {
  font-weight: 800;
}
.id {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.grow {
  flex: 1;
}
.controls {
  flex: none;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 16px;
  padding: 4px 16px;
  border-bottom: 1px solid var(--mt-line);
}
.control {
  display: flex;
  align-items: center;
  gap: 8px;
}
.k {
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--mt-muted);
}
.sub {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
}
.stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--mt-muted);
}
.stat.bad {
  color: var(--mt-bad);
}
.v {
  font-size: var(--mt-fs-md);
  font-weight: 600;
  color: var(--mt-ink);
}
.stat.bad .v {
  color: inherit;
}
.used { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.commit { display: inline-flex; align-items: center; gap: 6px; }
.notice { margin: 0; padding: 8px 18px; font-size: var(--mt-fs-md); }
.notice.warn { background: var(--mt-warn-bg); color: var(--mt-warn-ink); font-weight: 600; }
.notice.bad { color: var(--mt-bad); }
.extras { border-bottom: 1px solid var(--mt-line); }
</style>
