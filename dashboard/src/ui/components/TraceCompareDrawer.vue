<script setup lang="ts">
import type { TraceDetailResponse } from "@contract";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { formatCostUsd, formatCount, formatDateTime, formatDuration, shortId } from "@/domain/format";
import { defaultSelection } from "@/domain/thread-drawer";
import { formatChange, relativeChange, unmatchedSpans } from "@/domain/trace-compare";
import { findNode } from "@/domain/waterfall";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Card from "./Card.vue";
import ErrorBanner from "./ErrorBanner.vue";
import LoadingState from "./LoadingState.vue";
import SegmentedControl from "./SegmentedControl.vue";
import SpanInspector from "./SpanInspector.vue";
import SpanTree from "./SpanTree.vue";
import { PhDatabase, PhPencilSimple, PhX } from "@phosphor-icons/vue";
import { t } from "../i18n";

/**
 * Dos trazas lado a lado (M2): A a la izquierda y B a la derecha, cada una con sus cifras, su árbol de pasos y el
 * Input/Output del paso elegido. En B se marca cuánto cambia cada cifra, y en ambas los pasos sin pareja.
 */
const props = defineProps<{ ids: [string, string] }>();
const emit = defineEmits<{ close: []; swap: []; annotate: [traceId: string]; addToDataset: [traceId: string] }>();

const api = useTraceApi();
const pair = useAsync((signal) => Promise.all([api.getTrace(props.ids[0], signal), api.getTrace(props.ids[1], signal)]));
const load = () => void pair.run();
watch(() => props.ids.join(","), load, { immediate: true });
// al cambiar de par, los datos anteriores no se enseñan con las letras nuevas
const traces = computed(() => {
  const d = pair.data.value;
  return d && d[0].traceId === props.ids[0] && d[1].traceId === props.ids[1] ? d : null;
});

const detail = ref<"summary" | "full">("full");
const detailOptions = computed(() => [
  { value: "full", label: t("threadDrawer.full"), testid: "compare-full" },
  { value: "summary", label: t("threadDrawer.summary"), testid: "compare-summary" },
]);
const rootsOf = (trace: TraceDetailResponse) => (detail.value === "full" ? trace.roots : trace.roots.map((root) => ({ ...root, children: [] })));

const picked = ref<Record<string, string>>({});
const select = (traceId: string, spanId: string) => (picked.value = { ...picked.value, [traceId]: spanId });
function selectedNode(trace: TraceDetailResponse) {
  const roots = rootsOf(trace);
  const chosen = picked.value[trace.traceId];
  const spanId = (chosen && findNode(roots, chosen) ? chosen : null) ?? defaultSelection([{ ...trace, roots }])?.spanId;
  return spanId ? findNode(trace.roots, spanId) : null;
}

interface Stat {
  key: string;
  label: string;
  value: string;
  change: string | null;
  tone: "up" | "down" | "same";
}
function statsOf(trace: TraceDetailResponse, base: TraceDetailResponse | null): Stat[] {
  // `costly`: subir es peor (rojo) y bajar mejor (verde); los spans solo cuentan cuántos hay de más o de menos
  const stat = (key: string, label: string, value: string, a: number | undefined, b: number, costly = true): Stat => {
    const change = a === undefined ? null : relativeChange(a, b);
    const text = a === undefined ? null : costly ? (change === null ? null : formatChange(change)) : `${b - a > 0 ? "+" : ""}${b - a}`;
    return { key, label, value, change: text, tone: !costly || a === undefined || a === b ? "same" : b > a ? "up" : "down" };
  };
  return [
    stat("latency", t("threadDrawer.latency"), formatDuration(trace.durationMs), base?.durationMs, trace.durationMs),
    stat("tokens", t("threadDrawer.tokens"), trace.totalTokens ? formatCount(trace.totalTokens) : "–", base?.totalTokens, trace.totalTokens),
    stat("cost", t("threadDrawer.cost"), formatCostUsd(trace.totalCostUsd || null) ?? "–", base?.totalCostUsd, trace.totalCostUsd),
    stat("spans", t("threadDrawer.spans"), formatCount(trace.spanCount), base?.spanCount, trace.spanCount, false),
  ];
}

const columns = computed(() => {
  if (!traces.value) return [];
  const [a, b] = traces.value;
  const unmatched = unmatchedSpans(a.roots, b.roots);
  const tags = (ids: string[], label: string) => new Map(ids.map((id) => [id, label]));
  return [
    { letter: "A", trace: a, stats: statsOf(a, null), tags: tags(unmatched.onlyA, t("traceCompare.only_in", { side: "A" })) },
    { letter: "B", trace: b, stats: statsOf(b, a), tags: tags(unmatched.onlyB, t("traceCompare.only_in", { side: "B" })) },
  ];
});

const onKey = (e: KeyboardEvent) => e.key === "Escape" && emit("close");
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" data-testid="compare-backdrop" @click="emit('close')" />
    <Card as="aside" padding="none" block class="drawer" :aria-label="t('traceCompare.title')" data-testid="compare-drawer">
      <header class="bar">
        <span class="title">{{ t("traceCompare.title") }}</span>
        <span class="id mono">{{ shortId(ids[0]) }} ↔ {{ shortId(ids[1]) }}</span>
        <span class="grow" />
        <SegmentedControl size="sm" :aria-label="t('threadDrawer.detail')" :options="detailOptions" :model-value="detail" @update:model-value="detail = $event as 'summary' | 'full'" />
        <Button size="sm" data-testid="compare-swap" @click="emit('swap')">{{ t("traceCompare.swap") }}</Button>
        <Button variant="icon" size="sm" :aria-label="t('threadDrawer.close')" data-testid="compare-close" @click="emit('close')"><PhX :size="18" aria-hidden="true" /></Button>
      </header>

      <ErrorBanner v-if="pair.error.value" :error="pair.error.value" @retry="load" />
      <LoadingState v-else-if="!traces" size="lg" fill />
      <div v-else class="columns">
        <section v-for="c in columns" :key="c.letter" class="column" :aria-label="t('traceCompare.trace_side', { side: c.letter })" :data-testid="`compare-${c.letter}`">
          <div class="head">
            <span class="letter">{{ c.letter }}</span>
            <span class="id mono" :title="c.trace.traceId">{{ c.trace.traceId }}</span>
            <span class="date">{{ formatDateTime(c.trace.startTime) }}</span>
            <span class="grow" />
            <Button size="sm" data-testid="compare-annotate" @click="emit('annotate', c.trace.traceId)"><PhPencilSimple :size="16" aria-hidden="true" />{{ t("threadDrawer.annotate") }}</Button>
            <Button size="sm" data-testid="compare-dataset" @click="emit('addToDataset', c.trace.traceId)"><PhDatabase :size="16" aria-hidden="true" />{{ t("threadDrawer.add_to_dataset") }}</Button>
          </div>
          <dl class="stats">
            <div v-for="s in c.stats" :key="s.key" class="stat" :data-testid="`stat-${s.key}`">
              <dt>{{ s.label }}</dt>
              <dd class="mono">{{ s.value }} <span v-if="s.change" class="change" :class="s.tone">{{ s.change }}</span></dd>
            </div>
          </dl>
          <Card as="div" padding="sm" block class="tree">
            <SpanTree :roots="rootsOf(c.trace)" :total-ms="c.trace.durationMs" :selected-id="selectedNode(c.trace)?.spanId ?? null" :tags="c.tags" @select="(spanId: string) => select(c.trace.traceId, spanId)" />
          </Card>
          <SpanInspector v-if="selectedNode(c.trace)" :node="selectedNode(c.trace)!" :empty-hint="t('threadDrawer.span_has_no_content')" />
        </section>
      </div>
    </Card>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 990;
  background: var(--martia-overlay);
}
.drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: min(64px, 4vw);
  z-index: 991;
  border-radius: 0;
  box-shadow: var(--mt-shadow-float);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.bar {
  flex: none;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px 10px 16px;
  border-bottom: 1px solid var(--mt-line);
}
.title {
  font-weight: 800;
}
.id {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--mt-muted);
}
.grow {
  flex: 1;
}
.columns {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 14px;
  padding: 12px 14px;
  background: var(--mt-bg);
}
.column {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
}
.letter {
  padding: 2px 10px;
  border-radius: var(--mt-radius-xs);
  background: var(--mt-accent);
  color: var(--mt-accent-ink);
  font-weight: 800;
}
.date {
  font-size: 12px;
  color: var(--mt-muted);
}
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  margin: 0;
}
.stat {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.stat dt {
  font-size: 12px;
  color: var(--mt-muted);
}
.stat dd {
  margin: 0;
  font-weight: 600;
}
.change.up {
  color: var(--mt-err-ink);
}
.change.down {
  color: var(--mt-ok-ink);
}
.change.same {
  color: var(--mt-muted);
}
@media (max-width: 899px) {
  .drawer { left: 0; }
  .columns { grid-template-columns: minmax(0, 1fr); }
}
</style>
