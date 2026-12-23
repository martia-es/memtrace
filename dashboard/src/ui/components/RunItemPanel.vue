<script setup lang="ts">
import type { DatasetRunItemResultDto, ScoreDto } from "@contract";
import { computed, onBeforeUnmount, onMounted } from "vue";
import { useRoute } from "vue-router";
import { formatDuration } from "@/domain/format";
import Button from "./Button.vue";
import Pill from "./Pill.vue";
import Card from "./Card.vue";
import { t } from "../i18n";

const route = useRoute();
const props = defineProps<{ item: DatasetRunItemResultDto; position: number; total: number; hasPrev: boolean; hasNext: boolean }>();
const emit = defineEmits<{ close: []; prev: []; next: [] }>();

function text(value: unknown): string {
  if (value === null || value === undefined) return "–";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function failed(s: ScoreDto): boolean {
  return s.dataType === "boolean" && s.value !== "true";
}

function pillClass(s: ScoreDto): "neutral" | "ok" | "error" {
  if (s.dataType !== "boolean") return "neutral";
  return s.value === "true" ? "ok" : s.value === "false" ? "error" : "neutral";
}

function sourceLabel(s: ScoreDto): string {
  return s.source === "llm_judge" ? "LLM judge" : s.source === "human" ? "human" : "rule-based";
}

function judgeLine(s: ScoreDto): string | null {
  if (!s.judgeModel && !s.judgePromptHash) return null;
  return `${s.judgeModel ?? "unknown model"}${s.judgePromptHash ? ` · rubric ${s.judgePromptHash}` : ""}`;
}

/** Los que fallan primero: es lo que se viene a buscar al abrir el panel. */
const scores = computed(() => [...props.item.scores].sort((a, b) => Number(failed(b)) - Number(failed(a))));
const failedCount = computed(() => props.item.scores.filter(failed).length + (props.item.error ? 1 : 0));
const telemetry = computed(() => props.item.telemetry);
/** Sin telemetría la traza no está en el almacén (no se exportó o expiró): el enlace daría "no existe". */
const traceLink = computed(() => (props.item.traceId && props.item.telemetry ? { name: "trace", params: { experimentId: route.params.experimentId as string, traceId: props.item.traceId } } : null));

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") emit("close");
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <aside class="item-panel" data-testid="run-item-panel" :aria-label="t('runItemPanel.item_detail')">
    <header class="head">
      <div class="title">
        <strong>{{ t("runItemPanel.item_n", { n: item.itemIndex + 1 }) }}</strong>
        <span class="muted">{{ t("runItemPanel.position_of_total", { position, total }) }}</span>
        <Pill tone="error" v-if="failedCount > 0">{{ t("runItemPanel.count_failed", { count: failedCount }) }}</Pill>
        <Pill tone="ok" v-else>{{ t("runItemPanel.all_passed") }}</Pill>
      </div>
      <div class="nav">
        <Button v-if="traceLink" size="sm" :to="traceLink" data-testid="run-item-trace">{{ t("runItemPanel.open_trace") }}</Button>
        <span v-else-if="item.traceId" class="muted small" data-testid="run-item-no-trace" :title="t('runItemPanel.the_trace_was_not_stored_or')">{{ t("runItemPanel.trace_not_available") }}</span>
        <Button variant="icon" :disabled="!hasPrev" :aria-label="t('runItemPanel.previous_item')" data-testid="run-item-prev" @click="emit('prev')">‹</Button>
        <Button variant="icon" :disabled="!hasNext" :aria-label="t('runItemPanel.next_item')" data-testid="run-item-next" @click="emit('next')">›</Button>
        <Button variant="icon" :aria-label="t('runItemPanel.close')" data-testid="run-item-close" @click="emit('close')">✕</Button>
      </div>
    </header>

    <div class="body">
      <h3 class="question">{{ text(item.input) }}</h3>

      <Card as="section" gap="sm" v-if="item.error" class="card err-card">
        <h4>{{ t("runItemPanel.error") }}</h4>
        <pre class="block err">{{ item.error }}</pre>
      </Card>

      <div class="outputs">
        <Card as="section" gap="sm" class="card">
          <h4>{{ t("runItemPanel.expected_output") }}</h4>
          <pre class="block" :class="{ empty: item.expectedOutput == null }">{{ text(item.expectedOutput) }}</pre>
        </Card>
        <Card as="section" gap="sm" class="card" :class="{ 'err-card': failedCount > 0 && !item.error }">
          <h4>{{ t("runItemPanel.generated_output") }}</h4>
          <pre class="block" :class="{ empty: item.output == null }">{{ text(item.output) }}</pre>
        </Card>
      </div>

      <Card as="section" gap="sm" class="card flush">
        <h4 class="bar">{{ t("runItemPanel.scores") }}</h4>
        <p v-if="scores.length === 0" class="muted pad">{{ t("runItemPanel.this_item_has_no_scores") }}</p>
        <div v-for="s in scores" :key="s.name" class="score" :class="{ bad: failed(s) }" :data-testid="`run-item-score-${s.name}`">
          <div class="score-head">
            <span class="mono name">{{ s.name }}</span>
            <Pill :tone="pillClass(s)">{{ s.dataType === "boolean" ? s.value.toUpperCase() : s.value }}</Pill>
            <span class="spacer" />
            <span class="muted small">{{ s.dataType }} · {{ sourceLabel(s) }}</span>
          </div>
          <p v-if="s.comment" class="comment" :class="{ bad: failed(s) }">{{ s.comment }}</p>
          <p v-else class="muted small">{{ t("runItemPanel.no_explanation_recorded_by_the_evaluator") }}</p>
          <p v-if="judgeLine(s)" class="muted small">{{ t('runItemPanel.judge_line', { line: judgeLine(s) }) }}</p>
        </div>
      </Card>

      <Card as="section" gap="sm" v-if="telemetry" class="card">
        <h4>{{ t("runItemPanel.telemetry") }}</h4>
        <div class="telemetry">
          <div><span class="muted small">{{ t("runItemPanel.latency") }}</span><strong class="mono">{{ formatDuration(telemetry.latencyMs) }}</strong></div>
          <div><span class="muted small">{{ t("runItemPanel.tokens_in_out") }}</span><strong class="mono">{{ telemetry.inputTokens }} / {{ telemetry.outputTokens }}</strong></div>
          <div v-if="telemetry.costUsd !== null"><span class="muted small">{{ t("runItemPanel.cost") }}</span><strong class="mono">${{ telemetry.costUsd.toFixed(4) }}</strong></div>
        </div>
      </Card>
    </div>
  </aside>
</template>

<style scoped>
.item-panel { width: clamp(560px, 46vw, 820px); flex: none; display: flex; flex-direction: column; min-height: 0; background: var(--mt-bg); border: 1px solid var(--mt-line); border-radius: var(--mt-radius-lg); overflow: hidden; font-size: var(--mt-fs-md); }
.head { flex: none; height: 52px; box-sizing: border-box; padding: 0 14px 0 20px; display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--mt-card, #fff); border-bottom: 1px solid var(--mt-line); font-size: var(--mt-fs-md); }
.title { display: flex; align-items: center; gap: 10px; }
.nav { display: flex; align-items: center; gap: 6px; }

.body { flex: 1; min-height: 0; overflow: auto; padding: 18px 20px 24px; display: flex; flex-direction: column; gap: 14px; }
.question { margin: 0; font-size: var(--mt-fs-lg); font-weight: 800; letter-spacing: -0.01em; line-height: 1.35; overflow-wrap: anywhere; }
.outputs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.card { padding: 12px 16px; }
.card.flush { padding: 0; gap: 0; overflow: hidden; }
.card.err-card { border-color: var(--mt-err); }
h4 { margin: 0; font-size: var(--mt-fs-sm); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--mt-muted); }
h4.bar { padding: 11px 16px; background: var(--mt-soft); border-bottom: 1px solid var(--mt-line); font-size: var(--mt-fs-sm); color: var(--mt-ink); }
.block { margin: 0; font: inherit; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 260px; overflow: auto; }
.block.empty { color: var(--mt-faint); }
.block.err, .err-card h4 { color: var(--mt-err-ink); }
.score { padding: 14px 16px; border-bottom: 1px solid var(--mt-line-2); display: flex; flex-direction: column; gap: 8px; }
.score:last-child { border-bottom: 0; }
.score.bad { background: var(--mt-err-bg, rgba(225, 29, 72, 0.06)); }
.score-head { display: flex; align-items: center; gap: 10px; }
.name { font-weight: 600; }
.spacer { flex: 1; }
.comment { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.comment.bad { color: var(--mt-err-ink); font-weight: 600; }
.muted { color: var(--mt-muted); margin: 0; }
.pad { padding: 14px 16px; }
.small { font-size: var(--mt-fs-sm); }
.telemetry { display: flex; gap: 32px; flex-wrap: wrap; }
.telemetry div { display: flex; flex-direction: column; gap: 2px; }

</style>
