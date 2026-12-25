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
/** ancho de la barra: parte de los fallos que llegó a este paso (con un mínimo visible si hay alguno) */
const width = (stage: FunnelStageDto) => {
  const { counts } = props.funnel;
  return counts[stage] === 0 ? "0" : `${Math.max(3, (counts[stage] / Math.max(1, counts.failed)) * 100)}%`;
};
const toggle = (stage: FunnelStageDto) => (selected.value = selected.value === stage ? null : stage);
</script>

<template>
  <Card as="section" class="funnel" data-testid="summary-funnel">
    <header class="head">
      <h3>{{ t("agentSummary.funnel_title") }}</h3>
      <small class="muted">{{ t(funnel.truncated ? "agentSummary.funnel_partial" : "agentSummary.funnel_note", { count: funnel.scanned }) }}</small>
    </header>
    <p v-if="funnel.counts.failed === 0" class="muted">{{ t("agentSummary.funnel_none") }}</p>
    <template v-else>
      <div class="steps">
        <Button v-for="s in STAGES" :key="s" variant="link" class="step" :class="[`s-${s}`, { on: selected === s }]" :aria-pressed="selected === s" :data-testid="`funnel-${s}`" @click="toggle(s)">
          <span class="label">{{ t(`agentSummary.funnel_${s}`) }}</span><span class="track"><span class="fill" :style="{ width: width(s) }" /></span><b>{{ funnel.counts[s] }}</b>
        </Button>
      </div>
      <small class="muted">{{ t("agentSummary.funnel_fixed_help") }}</small>
    </template>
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
    <slot />
  </Card>
</template>

<style scoped>
.funnel { gap: 10px; }
.head { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; }
.head h3 { margin: 0; flex: 1 0 auto; font-size: var(--mt-fs-lg); font-weight: 800; }
.muted { margin: 0; color: var(--mt-muted); font-size: var(--mt-fs-sm); }
.steps { display: flex; flex-direction: column; gap: 4px; }
.steps .step { display: flex; align-items: center; gap: 12px; width: 100%; padding: 4px 6px; color: var(--mt-ink); text-decoration: none; }
.steps .step:hover, .steps .step.on { background: var(--mt-bg); }
.label { width: 92px; flex: none; text-align: left; color: var(--mt-muted); }
.track { flex: 1; min-width: 0; height: 28px; }
.fill { display: block; height: 100%; border-radius: var(--mt-radius-sm); }
.step b { min-width: 28px; text-align: right; font-size: var(--mt-fs-lg); font-weight: 800; }
.s-failed .fill { background: var(--mt-highlight); }
.s-reviewed .fill { background: var(--mt-warn); }
.s-in_dataset .fill { background: var(--mt-brand); }
.s-fixed .fill { background: var(--mt-ok); }
.list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.list li { display: flex; align-items: center; gap: 12px; font-size: var(--mt-fs-md); }
.what { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.what b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.link { font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-accent-text); text-decoration: none; }
.link:hover { text-decoration: underline; }
</style>
