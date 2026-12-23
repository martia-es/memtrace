<script setup lang="ts">
import type { SpanNodeDto } from "@contract";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { formatDuration } from "@/domain/format";
import { kindMeta } from "@/domain/meta";
import { guardrailGroups, type SpanFilter } from "@/domain/trace-summary";
import { ancestorIds, axisTicks, buildRows, parentIds, spanFacts, type WaterfallRow } from "@/domain/waterfall";
import Card from "./Card.vue";
import Pill from "./Pill.vue";
import { t } from "../i18n";

const props = withDefaults(
  defineProps<{
    roots: SpanNodeDto[];
    totalMs: number;
    selectedId: string | null;
    filter?: SpanFilter;
    /** fold the guardrail checks of each guardrail step into one row (they stay one click away) */
    groupGuardrails?: boolean;
    /** the span to flag as the slowest step */
    slowestId?: string | null;
    /** span id → label to show next to it (e.g. «Only in B» when comparing two traces) */
    tags?: ReadonlyMap<string, string>;
  }>(),
  { filter: "all", groupGuardrails: true, slowestId: null, tags: undefined },
);
defineEmits<{ select: [spanId: string] }>();

/** A bar narrower than this (in % of the turn) cannot hold its label: the label goes beside it. */
const INSIDE_MIN_PCT = 14;
const LABEL_GAP_PX = 6;

const groups = computed(() => guardrailGroups(props.roots));
// a group is folded unless a check failed or the selected span is inside it
const foldedGroups = (): Set<string> => {
  const keep = new Set(props.selectedId ? ancestorIds(props.roots, props.selectedId) : []);
  return new Set([...groups.value].filter(([id, g]) => g.failed === 0 && !keep.has(id)).map(([id]) => id));
};
const collapsed = ref<Set<string>>(props.groupGuardrails ? foldedGroups() : new Set());
// a new trace starts expanded, with the guardrail checks folded
watch(() => props.roots, () => (collapsed.value = props.groupGuardrails ? foldedGroups() : new Set()));
watch(
  () => props.groupGuardrails,
  (on) => {
    const next = new Set(collapsed.value);
    for (const id of groups.value.keys()) (on ? next.add(id) : next.delete(id));
    collapsed.value = next;
  },
);

const rows = computed(() => buildRows(props.roots, props.totalMs, collapsed.value, props.filter));
const ticks = computed(() => axisTicks(props.totalMs, 4));
const toggle = (spanId: string) => {
  const next = new Set(collapsed.value);
  if (!next.delete(spanId)) next.add(spanId);
  collapsed.value = next;
};
const kindsPresent = computed(() => [...new Set(rows.value.map((r) => r.node.kind))]);
const isError = (node: SpanNodeDto) => node.status.code === "error";

/** The bar: where the span starts on the turn's axis and how long it lasts. */
const barStyle = (r: WaterfallRow) => ({ left: `${r.leftPct}%`, width: `${r.widthPct}%`, background: isError(r.node) ? "var(--mt-err-bg)" : kindMeta(r.node.kind).bg, borderColor: isError(r.node) ? "var(--mt-err-ink)" : kindMeta(r.node.kind).color });
/**
 * The label sits on its bar when it fits. Otherwise it goes beside it, on the side with more room, and never wider
 * than that room: the name is cut with an ellipsis, the duration stays (the hover card has the full name).
 */
const labelStyle = (r: WaterfallRow) => {
  if (r.widthPct >= INSIDE_MIN_PCT) return { left: `${r.leftPct}%`, width: `${r.widthPct}%` };
  const endPct = r.leftPct + r.widthPct;
  const roomRight = 100 - endPct;
  if (roomRight >= r.leftPct) return { left: `calc(${endPct}% + ${LABEL_GAP_PX}px)`, maxWidth: `calc(${roomRight}% - ${LABEL_GAP_PX}px)` };
  return { right: `calc(${100 - r.leftPct}% + ${LABEL_GAP_PX}px)`, maxWidth: `calc(${r.leftPct}% - ${LABEL_GAP_PX}px)`, justifyContent: "flex-end" };
};

// la tarjeta con el desglose: fuera del árbol (Teleport) para que ningún contenedor con scroll la recorte
const HOVER_DELAY_MS = 250;
const CARD_WIDTH = 340;
const hover = ref<{ node: SpanNodeDto; left: number; top: number; above: boolean } | null>(null);
let hoverTimer: ReturnType<typeof setTimeout> | undefined;
const showCard = (node: SpanNodeDto, e: Event) => {
  clearTimeout(hoverTimer);
  const row = e.currentTarget as HTMLElement;
  const pointerX = e instanceof MouseEvent ? e.clientX : null;
  hoverTimer = setTimeout(() => {
    const rect = row.getBoundingClientRect();
    const left = Math.max(8, Math.min(pointerX ?? rect.left, window.innerWidth - CARD_WIDTH - 8));
    const above = rect.bottom + 230 > window.innerHeight;
    hover.value = { node, left, top: above ? rect.top - 6 : rect.bottom + 6, above };
  }, HOVER_DELAY_MS);
};
const hideCard = () => {
  clearTimeout(hoverTimer);
  hover.value = null;
};
onBeforeUnmount(hideCard);
defineExpose({ collapseAll: () => (collapsed.value = new Set(parentIds(props.roots))), expandAll: () => (collapsed.value = new Set()) });
</script>

<template>
  <div class="tree">
    <div class="axis" aria-hidden="true">
      <span v-for="tick in ticks" :key="tick.pct" class="axis-label" :class="{ first: tick.pct === 0, last: tick.pct === 100 }" :style="{ left: `${tick.pct}%` }">{{ tick.pct === 0 ? "0" : formatDuration(tick.ms) }}</span>
    </div>
    <div class="plot">
      <div class="grid" aria-hidden="true">
        <span v-for="tick in ticks" :key="tick.pct" class="grid-line" :style="{ left: `${tick.pct}%` }" />
      </div>
      <div class="rows" role="tree" :aria-label="t('spanTree.span_tree')">
        <button
          v-for="r in rows"
          :key="r.node.spanId"
          type="button"
          class="row"
          :class="{ selected: r.node.spanId === selectedId }"
          role="treeitem"
          :aria-selected="r.node.spanId === selectedId"
          :aria-level="r.depth + 1"
          :aria-expanded="r.hasChildren ? !r.collapsed : undefined"
          @click="$emit('select', r.node.spanId)"
          @mouseenter="showCard(r.node, $event)"
          @mouseleave="hideCard"
          @focus="showCard(r.node, $event)"
          @blur="hideCard"
        >
          <span class="bar" :class="{ err: isError(r.node) }" :style="barStyle(r)" />
          <span class="label" :class="{ inside: r.widthPct >= INSIDE_MIN_PCT, err: isError(r.node) }" :style="labelStyle(r)">
            <span v-if="r.hasChildren" class="caret" @click.stop="toggle(r.node.spanId)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#56655c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path :d="r.collapsed ? 'M9 6l6 6-6 6' : 'M6 9l6 6 6-6'" />
              </svg>
            </span>
            <span class="kind-box">
              <q-icon :name="kindMeta(r.node.kind).icon" :style="{ color: isError(r.node) ? 'var(--mt-err-ink)' : kindMeta(r.node.kind).color }" size="13px" />
            </span>
            <span class="name mono" :title="r.node.name">{{ r.node.name }}</span>
            <Pill v-if="r.collapsed && groups.get(r.node.spanId)" tone="ok" class="tag" data-testid="guardrail-group">{{ t("spanTree.count_checks_passed", { count: groups.get(r.node.spanId)!.total }) }}</Pill>
            <Pill v-if="r.node.spanId === slowestId" tone="warn" class="tag" data-testid="slowest-tag">{{ t("spanTree.slowest") }}</Pill>
            <Pill v-if="tags?.get(r.node.spanId)" tone="accent" class="tag" data-testid="span-tag">{{ tags.get(r.node.spanId) }}</Pill>
            <span class="dur mono">{{ formatDuration(r.node.durationMs) }}</span>
          </span>
        </button>
      </div>
    </div>
    <Teleport to="body">
      <Card v-if="hover" as="div" padding="sm" class="span-tip" :style="{ left: `${hover.left}px`, top: `${hover.top}px`, width: `${CARD_WIDTH}px`, transform: hover.above ? 'translateY(-100%)' : undefined }" data-testid="span-hover" role="tooltip">
        <div class="tip-head">
          <q-icon :name="kindMeta(hover.node.kind).icon" :style="{ color: isError(hover.node) ? 'var(--mt-err-ink)' : kindMeta(hover.node.kind).color }" size="14px" />
          <span class="mono tip-name">{{ hover.node.name }}</span>
          <span class="tip-kind">{{ kindMeta(hover.node.kind).label }}</span>
        </div>
        <dl class="tip-facts">
          <template v-for="fact in spanFacts(hover.node, totalMs)" :key="fact.label">
            <dt>{{ fact.label }}</dt>
            <dd class="mono">{{ fact.value }}</dd>
          </template>
        </dl>
      </Card>
    </Teleport>
    <div class="legend">
      <span v-for="k in kindsPresent" :key="k" class="legend-item">
        <span class="kind-box"><q-icon :name="kindMeta(k).icon" :style="{ color: kindMeta(k).color }" size="13px" /></span>{{ kindMeta(k).label }}
      </span>
      <span class="legend-item"><span class="sw" style="background: var(--mt-err-ink)" />{{ t("spanTree.error") }}</span>
    </div>
  </div>
</template>

<style scoped>
.tree {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}
.axis {
  position: relative;
  height: 20px;
  margin: 0 12px;
  color: var(--mt-muted);
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
  line-height: 20px;
}
.axis-label {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  white-space: nowrap;
}
.axis-label.first {
  transform: none;
}
.axis-label.last {
  transform: translateX(-100%);
}
.plot {
  position: relative;
  margin: 0 12px;
  overflow: hidden;
}
.grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.grid-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--mt-line-2);
}
.rows {
  position: relative;
  display: flex;
  flex-direction: column;
}
.row {
  position: relative;
  display: block;
  flex-shrink: 0;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: var(--mt-radius-sm);
  background: transparent;
  color: var(--mt-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.row:hover {
  background: color-mix(in srgb, var(--mt-soft-2) 70%, transparent);
}
.row.selected {
  background: var(--wf-selected);
  box-shadow: inset 0 0 0 1px var(--mt-accent);
}
.bar {
  position: absolute;
  top: 3px;
  height: 24px;
  box-sizing: border-box;
  border-radius: var(--mt-radius-sm);
}
.label {
  position: absolute;
  top: 3px;
  height: 24px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  white-space: nowrap;
}
.label.inside {
  padding: 0 6px;
  overflow: hidden;
}
.label.inside .dur {
  margin-left: auto;
}
.kind-box {
  width: 20px;
  height: 20px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--mt-radius-xs);
  background: var(--mt-card, #fff);
}
.caret {
  width: 12px;
  height: 12px;
  flex: none;
  display: flex;
}
.name {
  min-width: 0;
  font-size: var(--mt-fs-md);
  overflow: hidden;
  text-overflow: ellipsis;
}
.dur {
  flex: none;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.label.err .name,
.label.err .dur {
  color: var(--mt-err-ink);
}
.tag {
  flex: none;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 10px;
  padding: 12px 12px 0;
  border-top: 1px solid var(--mt-line-2);
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 5px;
}
.sw {
  width: 9px;
  height: 9px;
  border-radius: var(--mt-radius-xs);
}
.span-tip {
  position: fixed;
  z-index: 3000;
  box-sizing: border-box;
  pointer-events: none;
  box-shadow: var(--mt-shadow);
  font-size: var(--mt-fs-sm);
}
.tip-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
.tip-name {
  font-weight: 700;
  font-size: var(--mt-fs-md);
}
.tip-kind {
  margin-left: auto;
  color: var(--mt-muted);
}
.tip-facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px 16px;
  margin: 0;
}
.tip-facts dt {
  color: var(--mt-muted);
}
.tip-facts dd {
  margin: 0;
  min-width: 0;
  text-align: right;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
  line-clamp: 6;
  overflow: hidden;
}
</style>

