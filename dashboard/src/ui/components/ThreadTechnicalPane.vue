<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { TraceDetailResponse } from "@contract";
import { defaultSelection, type DrawerDetail } from "@/domain/thread-drawer";
import { findNode } from "@/domain/waterfall";
import { clampSplit, DEFAULT_SPLIT, KEY_STEP_PX, moveSplit, parseSplit } from "@/domain/pane-split";
import ConversationTree from "./ConversationTree.vue";
import SpanHarnessFields from "./SpanHarnessFields.vue";
import SpanInspector from "./SpanInspector.vue";
import Card from "./Card.vue";
import { t } from "../i18n";

/**
 * Vista técnica del panel, a dos columnas como el resto de inspectores: a la izquierda los threads (con sus spans en
 * «Full», solo los threads en «Summary») y a la derecha el elemento elegido. Con varios threads, mientras no se elija
 * un span a la derecha está la conversación completa.
 */
const props = defineProps<{ turns: TraceDetailResponse[]; detail: DrawerDetail; multi: boolean }>();

// «Summary»: solo la raíz de cada thread; «Full»: todo su árbol de spans
const shownTurns = computed(() => (props.detail === "full" ? props.turns : props.turns.map((turn) => ({ ...turn, roots: turn.roots.map((root) => ({ ...root, children: [] })) }))));
const selected = ref<{ traceId: string; spanId: string } | null>(null);
const valid = (s: typeof selected.value) => Boolean(s && shownTurns.value.some((turn) => turn.traceId === s.traceId && findNode(turn.roots, s.spanId)));
watch(
  [() => props.turns, () => props.detail],
  () => {
    if (!valid(selected.value)) selected.value = defaultSelection(shownTurns.value);
  },
  { immediate: true },
);
const select = (traceId: string, spanId: string) => (selected.value = { traceId, spanId });
const selectedNode = computed(() => {
  const s = selected.value;
  const turn = s ? props.turns.find((x) => x.traceId === s.traceId) : null;
  return s && turn ? findNode(turn.roots, s.spanId) : null;
});

// Divisor arrastrable entre los dos paneles: la fracción del izquierdo se recuerda en el navegador
const SPLIT_KEY = "mt.thread-pane.split";
const paneEl = ref<HTMLElement | null>(null);
const split = ref(parseSplit((() => { try { return localStorage.getItem(SPLIT_KEY); } catch { return null; } })()));
const dragging = ref(false);
const totalPx = () => paneEl.value?.clientWidth ?? 0;
const shownSplit = computed(() => clampSplit(split.value, totalPx() || Infinity));
const remember = () => {
  try { localStorage.setItem(SPLIT_KEY, String(split.value)); } catch { /* modo privado: no se recuerda */ }
};
let startX = 0;
let startSplit = 0;
const onMove = (e: PointerEvent) => (split.value = moveSplit(startSplit, e.clientX - startX, totalPx()));
function stopDrag() {
  if (!dragging.value) return;
  dragging.value = false;
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", stopDrag);
  remember();
}
function startDrag(e: PointerEvent) {
  startX = e.clientX;
  startSplit = split.value;
  dragging.value = true;
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", stopDrag);
}
function nudge(deltaPx: number) {
  split.value = moveSplit(split.value, deltaPx, totalPx());
  remember();
}
function reset() {
  split.value = DEFAULT_SPLIT;
  remember();
}
onBeforeUnmount(stopDrag);
</script>

<template>
  <div ref="paneEl" class="pane" :class="{ dragging }" :style="{ '--split': shownSplit }" data-testid="thread-technical">
    <Card as="section" padding="none" block class="left" :aria-label="t('threadDrawer.threads')">
      <ConversationTree :turns="shownTurns" :selected-trace-id="selected?.traceId ?? null" :selected-span-id="selected?.spanId ?? null" @select="select" />
    </Card>
    <div
      class="divider"
      role="separator"
      aria-orientation="vertical"
      tabindex="0"
      :aria-label="t('threadDrawer.resize_panes')"
      :aria-valuenow="Math.round(shownSplit * 100)"
      aria-valuemin="0"
      aria-valuemax="100"
      :title="t('threadDrawer.resize_panes_hint')"
      data-testid="pane-divider"
      @pointerdown.prevent="startDrag"
      @keydown.left.prevent="nudge(-KEY_STEP_PX)"
      @keydown.right.prevent="nudge(KEY_STEP_PX)"
      @dblclick="reset"
    />
    <div class="right">
      <template v-if="selectedNode">
        <SpanInspector :node="selectedNode" :empty-hint="t('threadDrawer.span_has_no_content')" />
        <SpanHarnessFields :node="selectedNode" />
      </template>
      <Card v-else as="section" padding="none" block class="empty">{{ t("threadDrawer.select_a_span") }}</Card>
    </div>
  </div>
</template>

<style scoped>
.pane {
  flex: 1;
  min-height: 0;
  display: grid;
  --split: 0.4;
  grid-template-columns: minmax(0, calc(var(--split) * 100fr)) 10px minmax(0, calc((1 - var(--split)) * 100fr));
  gap: 0;
  padding: 8px 14px;
  background: var(--mt-bg);
}
.left {
  box-sizing: border-box;
  padding: 8px 6px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
}
.right {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}
.divider {
  position: relative;
  cursor: col-resize;
  touch-action: none;
}
.divider::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 4px;
  width: 2px;
  border-radius: 1px;
  background: transparent;
}
.divider:hover::after,
.divider:focus-visible::after,
.dragging .divider::after {
  background: var(--mt-accent);
}
.divider:focus-visible { outline: none; }
.dragging { user-select: none; }
@media (max-width: 899px) {
  .pane { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .divider { display: none; }
}
.right-head {
  display: flex;
  align-items: center;
}
.grow {
  flex: 1;
}
.empty {
  padding: 30px;
  color: var(--mt-muted);
}
</style>
