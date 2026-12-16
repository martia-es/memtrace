<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { TraceDetailResponse } from "@contract";
import { defaultSelection, type DrawerDetail } from "@/domain/thread-drawer";
import { findNode } from "@/domain/waterfall";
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
</script>

<template>
  <div class="pane" data-testid="thread-technical">
    <Card as="section" padding="none" block class="left" :aria-label="t('threadDrawer.threads')">
      <ConversationTree :turns="shownTurns" :selected-trace-id="selected?.traceId ?? null" :selected-span-id="selected?.spanId ?? null" @select="select" />
    </Card>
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
  grid-template-columns: minmax(260px, 2fr) minmax(0, 3fr);
  gap: 12px;
  padding: 12px 14px;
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
