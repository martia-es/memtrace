<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { RetrievedDoc } from "@/domain/retrieved-docs";
import Card from "./Card.vue";
import Button from "./Button.vue";
import Pill from "./Pill.vue";
import { t } from "../i18n";

/** One retrieved document: its name (or number) and score, the text clamped to 3 lines and its metadata as labels. */
defineProps<{ doc: RetrievedDoc }>();

const LOW_SCORE = 0.5;
const pct = (score: number) => Math.round(Math.min(Math.max(score, 0), 1) * 100);

const body = ref<HTMLElement | null>(null);
const expanded = ref(false);
const clipped = ref(false);
const measure = () => {
  const el = body.value;
  if (el && !expanded.value) clipped.value = el.scrollHeight > el.clientHeight + 1;
};
let observer: ResizeObserver | null = null;
onMounted(() => {
  measure();
  if (typeof ResizeObserver === "undefined" || !body.value) return;
  observer = new ResizeObserver(measure);
  observer.observe(body.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <Card as="article" padding="sm" gap="sm" class="doc" :class="{ low: doc.score !== null && doc.score < LOW_SCORE }" data-testid="document-card">
    <div class="head">
      <q-icon name="description" size="16px" class="icon" />
      <span class="name" :title="doc.name ?? undefined">{{ doc.name ?? t("documentCard.title", { n: doc.rank }) }}</span>
      <span v-if="doc.score !== null" class="score">
        <Pill v-if="doc.score < LOW_SCORE" tone="warn">{{ t("conversationSteps.low_match") }}</Pill>
        <span class="bar"><span :style="{ width: `${pct(doc.score)}%` }" /></span>
        <span class="mono">{{ doc.score.toFixed(2) }}</span>
      </span>
    </div>
    <p ref="body" class="text" :class="{ clamp: !expanded }">{{ doc.text || t("conversationSteps.the_text_of_this_passage_was") }}</p>
    <Button v-if="clipped" variant="link" class="more" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? t("documentCard.show_less") : t("documentCard.show_more") }}</Button>
    <div v-if="doc.metadata.length" class="meta" data-testid="document-metadata">
      <Pill v-for="[k, v] in doc.metadata" :key="k" mono :title="`${k}: ${v}`">{{ k }}: {{ v }}</Pill>
    </div>
  </Card>
</template>

<style scoped>
.doc {
  font-size: var(--mt-fs-md);
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.icon {
  color: var(--mt-accent);
  flex-shrink: 0;
}
.name {
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.score {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--mt-fs-sm);
}
.bar {
  width: 80px;
  height: 6px;
  border-radius: 3px;
  background: var(--mt-line);
  overflow: hidden;
  display: block;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--mt-accent);
}
.low .bar span {
  background: var(--mt-warn);
}
.text {
  margin: 0;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.text.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.meta > * {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.more {
  align-self: flex-start;
}
</style>
