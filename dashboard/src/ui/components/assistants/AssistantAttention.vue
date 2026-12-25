<script setup lang="ts">
import { computed } from "vue";
import type { AssistantCardDto } from "@contract";
import { attentionItems, type AgentSummary, type AttentionItem } from "@/domain/agent-summary";
import { t, tp } from "../../i18n";
import Button from "../Button.vue";
import Card from "../Card.vue";
import LoadingState from "../LoadingState.vue";

/** Lo que necesita a una persona, lo más urgente primero; con un tic verde si no hay nada. El color va en el dato, no en el fondo. `summary` es null mientras carga. */
const props = defineProps<{ card: AssistantCardDto; summary: AgentSummary | null; experimentId: string }>();
const emit = defineEmits<{ review: []; causes: [] }>();

const items = computed(() => attentionItems(props.card, props.summary));
const detail = (i: AttentionItem) => (i.id === "review" ? t("assistantAttention.review_text") : i.names);
</script>

<template>
  <Card as="section" class="attention" :class="items.length > 0 ? 'todo' : 'fine'" role="status" data-testid="attention-card">
    <template v-if="items.length > 0">
      <div v-for="(i, n) in items" :key="i.id" class="item" :class="{ first: n === 0 }" :data-testid="`attention-${i.id}`">
        <p class="line"><b class="num">{{ i.count }}</b> <span class="what">{{ tp(`assistantAttention.${i.id}`, i.count) }}</span></p>
        <p v-if="detail(i)" class="detail">{{ detail(i) }}</p>
        <Button v-if="i.id === 'review'" :variant="n === 0 ? 'secondary' : 'link'" class="cta" data-testid="review-connections" @click="emit('review')">{{ t("assistantAttention.review_cta") }}</Button>
        <Button v-else-if="i.id === 'alerts'" :variant="n === 0 ? 'secondary' : 'link'" class="cta" :to="{ name: 'alerts', params: { experimentId } }">{{ t("assistantAttention.alerts_cta") }}</Button>
        <Button v-else-if="i.id === 'failing'" :variant="n === 0 ? 'secondary' : 'link'" class="cta" @click="emit('causes')">{{ t("assistantAttention.failing_cta") }}</Button>
      </div>
    </template>
    <LoadingState v-else-if="!summary" size="md" />
    <template v-else>
      <h2><span class="check" aria-hidden="true"><q-icon name="check" size="20px" /></span>{{ t("assistantAttention.ok") }}</h2>
      <p class="detail">{{ t("assistantAttention.ok_text") }}</p>
    </template>
    <p v-if="summary?.health" class="health" data-testid="summary-health"><b v-if="items.length === 0">{{ summary.health.title }}. </b>{{ summary.health.text }}</p>
  </Card>
</template>

<style scoped>
.attention { gap: 12px; padding: 20px; font-size: var(--mt-fs-md); }
p { margin: 0; }
.item { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.item:not(.first) { padding-top: 12px; border-top: 1px solid var(--mt-line-2); }
.line { display: flex; align-items: baseline; gap: 8px; }
.num { color: var(--mt-highlight-ink); font-weight: 800; }
.what { font-weight: 700; }
.first .num { font-size: var(--mt-fs-kpi); line-height: 1.1; letter-spacing: -0.02em; }
.first .what { font-size: var(--mt-fs-lg); font-weight: 800; line-height: 1.3; }
.item.first .cta { margin-top: 6px; }
.detail, .health { color: var(--mt-muted); }
h2 { display: flex; align-items: center; gap: 10px; margin: 0; font-size: var(--mt-fs-lg); font-weight: 800; }
.check { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: var(--mt-radius); background: var(--mt-ok-bg); color: var(--mt-ok-ink); }
.health { margin-top: auto; font-size: var(--mt-fs-sm); }
</style>
