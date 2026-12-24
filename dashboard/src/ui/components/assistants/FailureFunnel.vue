<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { FailureFunnelResponse, FunnelStageDto } from "@contract";
import { formatRelativeTime } from "@/domain/format";
import { t } from "../../i18n";
import Button from "../Button.vue";
import Card from "../Card.vue";

/** Embudo «de fallo a corrección» (M12). Cada paso incluye los siguientes; al pulsarlo se listan sus fallos. */
const props = defineProps<{ funnel: FailureFunnelResponse; experimentId: string; nowMs: number }>();

const STAGES: FunnelStageDto[] = ["failed", "reviewed", "in_dataset", "fixed"];
const LIST_LIMIT = 20;

const selected = ref<FunnelStageDto | null>(null);
watch(() => props.funnel, () => (selected.value = null));

const matching = computed(() => (selected.value ? props.funnel.items.filter((i) => STAGES.indexOf(i.stage) >= STAGES.indexOf(selected.value!)) : []));
const toggle = (stage: FunnelStageDto) => (selected.value = selected.value === stage ? null : stage);
</script>

<template>
  <Card as="section" class="funnel" data-testid="summary-funnel">
    <header class="head">
      <h3>{{ t("agentSummary.funnel_title") }}</h3>
      <small class="muted">{{ t(funnel.truncated ? "agentSummary.funnel_partial" : "agentSummary.funnel_note", { count: funnel.scanned }) }}</small>
    </header>
    <div class="steps">
      <Button v-for="s in STAGES" :key="s" class="step" :class="[`s-${s}`, { on: selected === s }]" :aria-pressed="selected === s" :data-testid="`funnel-${s}`" @click="toggle(s)">
        <b>{{ funnel.counts[s] }}</b><span>{{ t(`agentSummary.funnel_${s}`) }}</span>
      </Button>
    </div>
    <small class="muted">{{ t("agentSummary.funnel_fixed_help") }}</small>
    <template v-if="selected">
      <p v-if="matching.length === 0" class="muted">{{ t("agentSummary.funnel_empty") }}</p>
      <ul v-else class="list">
        <li v-for="f in matching.slice(0, LIST_LIMIT)" :key="f.traceId">
          <span class="what">
            <b>{{ f.input ?? f.traceId }}</b>
            <small class="muted">{{ formatRelativeTime(f.startTime, nowMs) }} · {{ f.reasons.map((r) => t(`agentSummary.funnel_reason_${r}`)).join(", ") }} · {{ t(`agentSummary.funnel_stage_${f.stage}`) }}</small>
          </span>
          <router-link :to="{ name: 'trace', params: { experimentId, traceId: f.traceId } }" class="link">{{ t("agentSummary.funnel_open") }} →</router-link>
        </li>
      </ul>
      <small v-if="matching.length > LIST_LIMIT" class="muted">{{ t("agentSummary.funnel_more", { shown: LIST_LIMIT, count: matching.length }) }}</small>
    </template>
  </Card>
</template>

<style scoped>
.funnel { gap: 10px; }
.head { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; }
.head h3 { margin: 0; flex: 1; font-size: var(--mt-fs-md); font-weight: 800; }
.muted { margin: 0; color: var(--mt-muted); font-size: var(--mt-fs-sm); }
.steps { display: grid; grid-template-columns: 5fr 4fr 3fr 3fr; gap: 8px; }
.steps .step { height: auto; min-width: 0; padding: 8px 6px; flex-direction: column; gap: 2px; white-space: normal; }
.step b { font-size: var(--mt-fs-kpi); line-height: 1.1; }
.step span { font-size: var(--mt-fs-sm); }
.steps .s-failed { background: var(--mt-err-bg); color: var(--mt-err-ink); }
.steps .s-reviewed { background: var(--mt-warn-bg); color: var(--mt-warn-ink); }
.steps .s-in_dataset { background: var(--mt-card); color: var(--mt-accent-text); }
.steps .s-fixed { background: var(--mt-ok-bg); color: var(--mt-ok-ink); }
.steps .step.on { border-color: var(--mt-accent); }
.list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.list li { display: flex; align-items: center; gap: 12px; font-size: var(--mt-fs-md); }
.what { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.what b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.link { font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-accent-text); text-decoration: none; }
.link:hover { text-decoration: underline; }
</style>
