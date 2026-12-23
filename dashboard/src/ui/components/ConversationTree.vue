<script setup lang="ts">
import type { TraceDetailResponse } from "@contract";
import { computed, nextTick, ref, watch } from "vue";
import { formatCostUsd, formatCount, formatDateTime, formatDuration } from "@/domain/format";
import StatusBadge from "./StatusBadge.vue";
import SpanTree from "./SpanTree.vue";
import Pill from "./Pill.vue";
import { t, tp } from "../i18n";
import { tr } from "../../domain/translate";
import { barHeight, slowThresholdMs, turnQuestion, turnState } from "@/domain/turn-strip";
import { rootSpan } from "@/domain/thread-drawer";

const props = defineProps<{ turns: TraceDetailResponse[]; selectedTraceId: string | null; selectedSpanId: string | null }>();
const emit = defineEmits<{ select: [traceId: string, spanId: string] }>();

const rootName = (t: TraceDetailResponse) => t.roots.find((r) => !r.orphan)?.name ?? t.roots[0]?.name ?? tr("conversationTree.trace");

// un solo turno a la vez: el del span elegido; sin elección, el último
const currentIndex = computed(() => {
  const i = props.turns.findIndex((turn) => turn.traceId === props.selectedTraceId);
  return i >= 0 ? i : props.turns.length - 1;
});
const current = computed(() => props.turns[currentIndex.value] ?? null);
const threshold = computed(() => slowThresholdMs(props.turns));
const maxMs = computed(() => Math.max(0, ...props.turns.map((turn) => turn.durationMs)));
const states = computed(() => props.turns.map((turn) => turnState(turn, threshold.value)));
const title = computed(() => (current.value ? turnQuestion(current.value) ?? current.value.framework ?? rootName(current.value) : ""));

const go = (i: number) => {
  const turn = props.turns[Math.min(Math.max(i, 0), props.turns.length - 1)];
  const root = turn ? rootSpan(turn) : null;
  if (turn && root) emit("select", turn.traceId, root.spanId);
};
const onKey = (e: KeyboardEvent) => {
  if (e.key === "ArrowLeft") go(currentIndex.value - 1);
  else if (e.key === "ArrowRight") go(currentIndex.value + 1);
  else return;
  e.preventDefault();
};

// con muchos turnos la tira hace scroll: la barra elegida se mantiene a la vista
const strip = ref<HTMLElement | null>(null);
watch(currentIndex, async () => {
  await nextTick();
  strip.value?.querySelectorAll<HTMLElement>("[aria-pressed=true]")[0]?.scrollIntoView?.({ block: "nearest", inline: "center" });
});

const summary = computed(() => {
  const durations = [...props.turns.map((t) => t.durationMs)].sort((a, b) => a - b);
  const mid = Math.floor(durations.length / 2);
  const p50 = durations.length === 0 ? 0 : durations.length % 2 ? durations[mid]! : (durations[mid - 1]! + durations[mid]!) / 2;
  const totalTokens = props.turns.reduce((sum, t) => sum + t.totalTokens, 0);
  const totalCostUsd = props.turns.reduce((sum, t) => sum + t.totalCostUsd, 0);
  const totalSpans = props.turns.reduce((sum, t) => sum + t.spanCount, 0);
  const errorRuns = props.turns.filter((t) => t.status === "error").length;
  return { count: props.turns.length, p50, totalTokens, totalCostUsd, totalSpans, errorRuns };
});
</script>

<template>
  <div class="conv-tree">
    <div class="summary">
      <span class="s-label">{{ t("conversationTree.summary") }}</span>
      <span class="s-item"><q-icon name="tag" size="14px" /> {{ tp("conversationTree.runs", summary.count) }}</span>
      <span class="s-item"><q-icon name="schedule" size="14px" /> P50 {{ formatDuration(summary.p50) }}</span>
      <span class="s-item"><q-icon name="account_tree" size="14px" /> {{ t("conversationTree.count_spans", { count: formatCount(summary.totalSpans) }) }}</span>
      <span v-if="summary.totalTokens" class="s-item"><q-icon name="toll" size="14px" /> {{ t("conversationTree.count_tokens", { count: formatCount(summary.totalTokens) }) }}</span>
      <span v-if="summary.totalCostUsd" class="s-item"><q-icon name="payments" size="14px" /> {{ formatCostUsd(summary.totalCostUsd) }}</span>
      <span v-if="summary.errorRuns" class="s-item err"><q-icon name="error" size="14px" /> {{ tp("conversationTree.runsWithError", summary.errorRuns) }}</span>
    </div>

    <section v-if="turns.length > 1" class="strip-card" :aria-label="t('conversationTree.turns')">
      <div class="strip-head">
        <span class="strip-title">{{ tr("conversationTree.turn_of", { n: currentIndex + 1, total: turns.length }) }}</span>
        <span class="grow" />
        <button type="button" class="step" :aria-label="t('conversationTree.previous_turn')" :disabled="currentIndex === 0" @click="go(currentIndex - 1)">‹</button>
        <button type="button" class="step" :aria-label="t('conversationTree.next_turn')" :disabled="currentIndex === turns.length - 1" @click="go(currentIndex + 1)">›</button>
      </div>
      <div ref="strip" class="strip" role="group" tabindex="0" @keydown="onKey">
        <button
          v-for="(turn, i) in turns"
          :key="turn.traceId"
          type="button"
          class="bar-cell"
          :aria-pressed="i === currentIndex"
          :aria-label="tr('conversationTree.turn_n', { n: i + 1 })"
          :data-state="states[i]"
          @click="go(i)"
        >
          <span class="bar" :style="{ height: `${Math.round(barHeight(turn.durationMs, maxMs) * 56)}px` }" />
          <span class="bar-n mono">{{ i + 1 }}</span>
        </button>
      </div>
      <p class="strip-hint">{{ t("conversationTree.strip_hint") }}</p>
    </section>

    <section v-if="current" class="turn" data-testid="turn-open">
      <header class="turn-head">
        <span class="turn-title" :title="title">{{ title }}</span>
        <span class="run-pills">
          <StatusBadge :status="current.status" />
          <Pill>{{ formatDuration(current.durationMs) }}</Pill>
          <Pill v-if="current.totalTokens">{{ tr("conversationTree.count_tok", { count: formatCount(current.totalTokens) }) }}</Pill>
          <Pill v-if="current.totalCostUsd">{{ formatCostUsd(current.totalCostUsd) }}</Pill>
          <Pill tone="error" v-if="current.errorCount">{{ tr("conversationTree.count_err", { count: current.errorCount }) }}</Pill>
        </span>
        <span class="muted run-time">{{ formatDateTime(current.startTime) }}</span>
      </header>
      <div class="run-body">
        <SpanTree
          :roots="current.roots"
          :total-ms="current.durationMs"
          :selected-id="current.traceId === selectedTraceId ? selectedSpanId : null"
          @select="(spanId) => emit('select', current!.traceId, spanId)"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.conv-tree {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  flex: 1;
}
.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--mt-line-2);
  font-size: var(--mt-fs-md);
  color: var(--mt-muted);
  flex-shrink: 0;
}
.s-label {
  font-weight: 700;
  color: var(--mt-ink);
}
.s-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.s-item.err {
  color: var(--mt-err-ink);
}
.strip-card {
  flex-shrink: 0;
  border: 1px solid var(--mt-line-2);
  border-radius: var(--mt-radius-lg);
  padding: 10px 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.strip-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.strip-title {
  font-weight: 700;
}
.grow {
  flex: 1;
}
.step {
  width: 26px;
  height: 24px;
  border: 1px solid var(--mt-line-2);
  border-radius: var(--mt-radius-sm);
  background: none;
  color: var(--mt-ink);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.step:disabled {
  opacity: 0.4;
  cursor: default;
}
.strip {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  overflow-x: auto;
  padding: 4px 2px 2px;
}
.bar-cell {
  flex: 1 0 14px;
  max-width: 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  height: 78px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--mt-muted);
  cursor: pointer;
}
.bar {
  width: 100%;
  border-radius: 3px 3px 0 0;
  background: var(--mt-accent);
  opacity: 0.5;
}
.bar-cell[data-state="slow"] .bar {
  background: var(--mt-warn);
}
.bar-cell[data-state="error"] .bar {
  background: var(--mt-err);
}
.bar-cell[aria-pressed="true"] {
  color: var(--mt-ink);
  font-weight: 700;
}
.bar-cell[aria-pressed="true"] .bar {
  opacity: 1;
  outline: 2px solid var(--mt-ink);
  outline-offset: 2px;
}
.bar-n {
  font-size: var(--mt-fs-sm);
}
.strip-hint {
  margin: 0;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.turn {
  border: 1px solid var(--mt-line-2);
  border-radius: var(--mt-radius-lg);
  overflow-y: auto;
  min-height: 0;
}
.turn-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 10px 12px;
}
.turn-title {
  font-weight: 800;
  font-size: var(--mt-fs-md);
  min-width: 0;
  flex: 1 1 100%;
}
.run-time {
  font-size: var(--mt-fs-sm);
  margin-left: auto;
}
.run-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}
.run-body {
  padding: 8px 8px 10px;
  border-top: 1px solid var(--mt-line-2);
}
</style>
