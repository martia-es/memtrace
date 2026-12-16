<script setup lang="ts">
import type { TraceDetailResponse } from "@contract";
import { computed } from "vue";
import { harnessEvents, harnessFields, type HarnessEventKind } from "@/domain/harness-view";
import { t, tp } from "../i18n";
import Card from "./Card.vue";
import Pill from "./Pill.vue";

/**
 * Vista "Harness" del detalle de una conversación: qué hizo el harness (línea de tiempo del núcleo común) y lo que
 * cuenta cada uno por su cuenta (campos dinámicos, agrupados por prefijo). Sirve a cualquier harness: solo lee atributos.
 */
const props = defineProps<{ turns: TraceDetailResponse[] }>();
const emit = defineEmits<{ select: [traceId: string, spanId: string] }>();

const events = computed(() => harnessEvents(props.turns));
const groups = computed(() => harnessFields(props.turns));
const origin = computed(() => (events.value[0] ? Date.parse(events.value[0].startTime) : 0));
const clock = (iso: string) => {
  const seconds = Math.max(0, Math.round((Date.parse(iso) - origin.value) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};
const TONE: Record<HarnessEventKind, "neutral" | "accent" | "ok" | "error" | "warn" | "info"> = { turn: "neutral", model: "accent", tool: "neutral", permission: "ok", denied: "error", change: "warn", check: "info", transition: "info", delivery: "info" };
const KIND_LABEL = (kind: HarnessEventKind) => t(`harnessView.kind.${kind}`);
</script>

<template>
  <div class="harness-view" data-testid="harness-view">
    <Card as="section" padding="none" block class="timeline" :aria-label="t('harnessView.what_the_harness_did')">
      <header class="card-head">
        <h2>{{ t("harnessView.what_the_harness_did") }}</h2>
        <span class="muted">{{ tp("harnessView.events", events.length) }}</span>
      </header>
      <p v-if="!events.length" class="muted empty">{{ t("harnessView.no_events") }}</p>
      <button v-for="ev in events" :key="ev.key" type="button" class="event" :class="{ failed: ev.failed }" :style="{ paddingLeft: `${16 + ev.depth * 14}px` }" data-testid="harness-event" @click="emit('select', ev.traceId, ev.spanId)">
        <span class="mono muted time">{{ clock(ev.startTime) }}</span>
        <Pill :tone="TONE[ev.kind]" class="kind">{{ KIND_LABEL(ev.kind) }}</Pill>
        <span class="text">
          <span class="title">{{ ev.title }}</span>
          <span v-if="ev.detail" class="muted detail">{{ ev.detail }}</span>
          <span v-if="ev.outside.length" class="outside">{{ t("harnessView.outside_scope", { files: ev.outside.join(", ") }) }}</span>
        </span>
      </button>
    </Card>

    <Card as="section" padding="none" block class="fields" :aria-label="t('harnessView.from_the_harness')">
      <header class="card-head">
        <h2>{{ t("harnessView.from_the_harness") }}</h2>
        <Pill tone="highlight">{{ t("harnessView.dynamic") }}</Pill>
      </header>
      <div class="fields-body">
        <p class="muted hint">{{ t("harnessView.fields_hint") }}</p>
        <p v-if="!groups.length" class="muted">{{ t("harnessView.no_fields") }}</p>
        <section v-for="group in groups" :key="group.prefix" class="group" data-testid="harness-field-group">
          <h3 class="mono">{{ group.prefix }}</h3>
          <div v-for="field in group.fields" :key="field.key" class="field">
            <span class="mono muted">{{ field.key }}</span>
            <span class="mono value">{{ field.values.join(", ") }}</span>
          </div>
        </section>
      </div>
    </Card>
  </div>
</template>

<style scoped>
.harness-view {
  display: grid;
  grid-template-columns: minmax(300px, 3fr) minmax(0, 2fr);
  gap: 12px;
  align-items: start;
}
.timeline,
.fields {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid var(--mt-line);
}
.card-head h2 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}
.event {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 9px 16px;
  border: 0;
  border-bottom: 1px solid var(--mt-line);
  background: transparent;
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.event:hover {
  background: var(--mt-bg);
}
.event.failed {
  background: var(--mt-err-soft, transparent);
}
.time {
  width: 36px;
  flex: none;
  padding-top: 3px;
}
.kind {
  width: 96px;
  flex: none;
  justify-content: center;
}
.text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.title {
  font-weight: 700;
  word-break: break-word;
}
.detail {
  word-break: break-word;
}
.outside {
  color: var(--mt-err-ink);
  word-break: break-word;
}
.fields-body {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hint {
  margin: 0 0 6px;
}
.group h3 {
  margin: 10px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--mt-accent-text);
}
.field {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 0;
  border-top: 1px solid var(--mt-line);
}
.value {
  text-align: right;
  word-break: break-word;
}
.empty {
  margin: 0;
  padding: 20px;
}
@media (max-width: 1100px) {
  .harness-view {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
