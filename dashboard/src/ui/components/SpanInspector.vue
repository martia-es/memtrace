<script setup lang="ts">
import type { SpanNodeDto } from "@contract";
import { computed, ref } from "vue";
import { formatDateTime, formatDuration } from "@/domain/format";
import { kindMeta } from "@/domain/meta";
import { genAiRows, spanIo, type IoBlock } from "@/domain/span-io";
import { retrievedDocs } from "@/domain/retrieved-docs";
import IoPanel from "./IoPanel.vue";
import Card from "./Card.vue";
import SegmentedControl from "./SegmentedControl.vue";
import { t } from "../i18n";
import EmptyState from "./EmptyState.vue";

const props = defineProps<{ node: SpanNodeDto; emptyHint: string }>();

const parseMetadataRows = (raw: string | undefined): [string, string | number][] => {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)] as [string, string]);
    }
    if (Array.isArray(parsed)) {
      return [["value", parsed.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(", ")]];
    }
  } catch {
    // the value is already plain text: show as-is
  }

  return [["value", raw]];
};

const cur = computed(() => {
  const n = props.node;
  const io = spanIo(n);
  const chat = n.content?.inputMessages !== undefined;
  const output: IoBlock[] = n.status.code === "error" ? [{ label: "error", text: n.status.message || t("spanInspector.the_span_ended_with_an_error"), structured: false, role: "error" }, ...io.output] : io.output;
  const metaTags = (() => {
    const raw = n.attributes["memtrace.tags"];
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return [[t("spanInspector.tags"), parsed.map(String).join(", ")]] as [string, string][];
    } catch {
      // fallback
    }
    return [[t("spanInspector.tags"), raw]] as [string, string][];
  })();

  return {
    kind: kindMeta(n.kind),
    io,
    output,
    docs: retrievedDocs(n),
    inBadge: chat ? `${io.input.length} ${io.input.length === 1 ? "message" : "messages"}` : n.content?.toolArguments !== undefined ? "arguments" : "input",
    outBadge: n.status.code === "error" ? "error" : n.content?.outputMessages !== undefined ? "response" : n.content?.toolResult !== undefined ? "result" : "output",
    attrs: Object.entries(n.attributes),
    events: n.events.map((e) => ({ ...e, offset: Date.parse(e.time) - Date.parse(n.startTime) })),
    meta: [
      ...genAiRows(n),
      ...(io.params ?? []),
      ...parseMetadataRows(n.attributes["memtrace.metadata"]),
      ...metaTags,
      [t("spanInspector.service"), n.serviceName],
      [t("spanInspector.start_time"), formatDateTime(n.startTime)],
      [t("spanInspector.offset"), `+${formatDuration(n.offsetMs)}`],
      [t("spanInspector.span_id"), n.spanId],
      [t("spanInspector.parent"), n.parentSpanId ?? "–"],
    ] as [string, string | number][],
  };
});

type Tab = "attrs" | "events" | "meta";
const tab = ref<Tab>("attrs");
const tabs = computed(() => [
  { key: "attrs" as const, label: t("spanInspector.attributes"), count: cur.value.attrs.length },
  { key: "events" as const, label: t("spanInspector.events"), count: cur.value.events.length },
  { key: "meta" as const, label: t("spanInspector.metadata"), count: cur.value.meta.length },
]);
</script>

<template>
  <Card as="section" padding="none" block class="inspector" :aria-label="t('spanInspector.selected_span_details')">
    <div class="head">
      <span class="kind-box" :style="{ background: cur.kind.bg }"><q-icon :name="cur.kind.icon" :style="{ color: cur.kind.color }" size="16px" /></span>
      <div class="title">
        <div class="name-row">
          <span class="mono name" :title="node.name">{{ node.name }}</span>
        </div>
      </div>
    </div>

    <div class="body">
      <div class="slot"><IoPanel :title="t('spanInspector.input')" :badge="cur.inBadge" :blocks="cur.io.input" :json="cur.io.inputJson" :empty-hint="emptyHint" /></div>
      <div class="slot"><IoPanel :title="t('spanInspector.output')" :badge="cur.outBadge" :badge-tone="node.status.code === 'error' ? 'error' : 'neutral'" :blocks="cur.output" :docs="cur.docs" :json="cur.io.outputJson" :empty-hint="emptyHint" /></div>

      <section class="tabs" :aria-label="t('spanInspector.span_metadata')">
        <SegmentedControl tabs :options="tabs.map((t) => ({ value: t.key, label: t.label, count: t.count }))" :model-value="tab" @update:model-value="tab = $event as Tab" />
        <div v-if="tab === 'attrs'" class="kv">
          <div v-for="[k, v] in cur.attrs" :key="k" class="kv-row"><span class="k" :title="k">{{ k }}</span><span class="val" :title="v">{{ v }}</span></div>
          <EmptyState v-if="cur.attrs.length === 0" variant="compact" icon="data_object">{{ t("spanInspector.no_additional_attributes") }}</EmptyState>
        </div>
        <div v-else-if="tab === 'events'" class="events">
          <div v-for="(e, i) in cur.events" :key="i" class="ev">
            <span class="muted">+{{ formatDuration(Math.max(0, e.offset)) }}</span>
            <span class="ev-name" :class="{ err: e.name === 'exception' }">{{ e.name }}</span>
            <span class="val" :title="JSON.stringify(e.attributes)">{{ Object.entries(e.attributes).map(([k, v]) => `${k}=${v}`).join(" · ") }}</span>
          </div>
          <EmptyState v-if="cur.events.length === 0" variant="compact" icon="event">{{ t("spanInspector.this_span_recorded_no_events") }}</EmptyState>
        </div>
        <div v-else class="kv">
          <div v-for="[k, v] in cur.meta" :key="k" class="kv-row"><span class="k">{{ k }}</span><span class="val">{{ v }}</span></div>
        </div>
      </section>
    </div>
  </Card>
</template>

<style scoped>
.inspector {
  box-sizing: border-box;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-width: 0;
  min-height: 0;
  /* Panel sólido: sin sombra, el borde marca los límites */
  box-shadow: none;
  border: 1px solid var(--mt-line);
}
.muted {
  color: var(--mt-muted);
}
.head {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
  flex-shrink: 0;
}
.kind-box {
  width: 30px;
  height: 30px;
  border-radius: var(--mt-radius-sm);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.title {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}
.name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.name {
  font-size: var(--mt-fs-read);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* input arriba, output abajo, metadata al final; la columna hace scroll si no cabe */
/* Un único scroll para todo el lateral: Input, Output y las pestañas fluyen en la misma columna
   en vez de cada uno con su propio scroll interno (si no, scrollear Input no mueve Output). */
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.slot {
  display: flex;
  flex-shrink: 0;
}
.slot > :deep(*) {
  flex: 1;
}
.tabs {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
  flex-shrink: 0;
}
.tabs .mt-segmented {
  align-self: flex-start;
}
.count {
  font-size: var(--mt-fs-sm);
  padding: 1px 7px;
  border-radius: var(--mt-radius-sm);
  background: var(--mt-line);
  color: var(--mt-muted);
}
.kv {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 20px;
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
}
.kv-row {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--mt-line-2);
}
.kv .k {
  color: var(--mt-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.val {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.events {
  display: flex;
  flex-direction: column;
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
}
.ev {
  display: grid;
  grid-template-columns: 76px 190px minmax(0, 1fr);
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid var(--mt-line-2);
}
.ev-name {
  font-weight: 500;
}
.ev-name.err {
  color: var(--mt-err-ink);
}
.empty {
  margin: 0;
  font-size: var(--mt-fs-md);
  font-family: var(--mt-sans);
}
@media (max-width: 1100px) {
  .kv {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
