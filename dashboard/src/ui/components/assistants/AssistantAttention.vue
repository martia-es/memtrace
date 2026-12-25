<script setup lang="ts">
import { computed } from "vue";
import type { AssistantCardDto } from "@contract";
import { attentionItems, type AgentSummary, type AttentionItem } from "@/domain/agent-summary";
import { t, tp } from "../../i18n";
import Button from "../Button.vue";
import LoadingState from "../LoadingState.vue";

/** Lo que necesita a una persona, lo más urgente en grande; en verde si no hay nada. `summary` es null mientras carga. */
const props = defineProps<{ card: AssistantCardDto; summary: AgentSummary | null; experimentId: string }>();
const emit = defineEmits<{ review: []; causes: [] }>();

const items = computed(() => attentionItems(props.card, props.summary));
const detail = (i: AttentionItem) => (i.id === "review" ? t("assistantAttention.review_text") : i.names);
</script>

<template>
  <section class="attention" :class="items.length > 0 ? 'todo' : 'fine'" role="status" data-testid="attention-card">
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
      <span class="check" aria-hidden="true"><q-icon name="check" size="30px" /></span>
      <h2>{{ t("assistantAttention.ok") }}</h2>
      <p class="detail">{{ t("assistantAttention.ok_text") }}</p>
    </template>
    <p v-if="summary?.health" class="health" data-testid="summary-health"><b v-if="items.length === 0">{{ summary.health.title }}. </b>{{ summary.health.text }}</p>
  </section>
</template>

<style scoped>
.attention { box-sizing: border-box; min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 24px; border-radius: var(--mt-radius); font-size: var(--mt-fs-md); }
.todo { background: var(--mt-highlight-soft); color: var(--mt-ink); }
.fine { background: var(--mt-ok-bg); color: var(--mt-ink); }
p { margin: 0; }
.item { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.item:not(.first) { padding-top: 12px; border-top: 1px solid color-mix(in srgb, var(--mt-highlight) 35%, transparent); }
.num { color: var(--mt-highlight-ink); font-weight: 800; }
.what { font-weight: 700; }
.first .line { display: flex; flex-direction: column; gap: 6px; }
.first .num { font-size: calc(var(--mt-fs-kpi) * 2); line-height: 1; letter-spacing: -0.03em; }
.first .what { font-size: var(--mt-fs-xl); font-weight: 800; line-height: 1.25; }
.item .cta { color: var(--mt-highlight-ink); }
.item.first .cta { margin-top: 6px; background: var(--mt-highlight-ink); border-color: var(--mt-highlight-ink); color: var(--mt-highlight-soft); }
.check { width: 56px; height: 56px; display: grid; place-items: center; border-radius: 50%; background: var(--mt-ok-ink); color: var(--mt-ok-bg); }
h2 { margin: 0; font-size: var(--mt-fs-xl); font-weight: 800; line-height: 1.25; }
.health { margin-top: auto; font-size: var(--mt-fs-sm); }
</style>
