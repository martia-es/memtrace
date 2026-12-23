<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import { computed, inject, reactive, ref, watch } from "vue";
import { useQuasar } from "quasar";
import type { AnnotationDto, ScoreConfigDto, TraceAnnotationsResponse, TraceQueueDto } from "@contract";
import { hasPermission } from "../composables/usePermissions";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import { shortId } from "@/domain/format";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import { numericChoices } from "../score-config-form";
import NewScoreConfigModal from "./NewScoreConfigModal.vue";
import Button from "./Button.vue";
import SegmentedControl from "./SegmentedControl.vue";
import { t, tp } from "../i18n";

/**
 * Anotación humana de una traza (ADR-037): una persona puntúa la traza (o un span) con las rúbricas del
 * experimento (ADR-036). Aquí solo se edita la anotación PROPIA; las de los demás se listan, y un admin
 * puede retirarlas. Los scores automáticos de la misma traza se muestran aparte, con su origen.
 */
const props = defineProps<{ traceId: string; experimentId: string; span: { spanId: string; name: string } | null }>();

const traceApi = useTraceApi();
const identityApi = useIdentityApi();
const $q = useQuasar();
const currentExperiment = inject(CURRENT_EXPERIMENT, computed(() => null));
const canModerate = computed(() => hasPermission(currentExperiment.value, "queue:manage"));

const configs = ref<ScoreConfigDto[]>([]);
const judgments = ref<TraceAnnotationsResponse>({ annotations: [], scores: [] });
// colas de revisión que contienen esta traza (ADR-050); informativo, si falla no impide anotar
const queues = ref<TraceQueueDto[]>([]);
const myUserId = ref<string | null>(null);
const loading = ref(true);
const savingId = ref<string | null>(null);
const showNewConfig = ref(false);

function notifyError(action: string, error: unknown) {
  const detail = error instanceof Error ? error.message : String(error);
  $q.notify({ message: `${action}: ${detail}`, color: "negative", timeout: 4000 });
}

async function load() {
  loading.value = true;
  try {
    const [me, list, annotated] = await Promise.all([
      identityApi.getMe(),
      identityApi.listScoreConfigs(props.experimentId),
      traceApi.listTraceAnnotations(props.traceId),
    ]);
    myUserId.value = me?.id ?? null;
    configs.value = list;
    judgments.value = annotated;
    queues.value = await traceApi.listTraceQueues(props.traceId).then((r) => r.items).catch(() => []);
  } catch (error) {
    notifyError(t("traceAnnotationsPanel.could_not_load_annotations"), error);
  } finally {
    loading.value = false;
  }
}
void load();

// ---- scope: the whole trace or the span selected in the tree ----
const SCOPE_OPTIONS = [{ value: "trace", get label() { return t("traceAnnotationsPanel.whole_trace"); } }, { value: "span", get label() { return t("traceAnnotationsPanel.selected_span"); } }];
const onSpan = ref(false);
const scopeSpanId = computed(() => (onSpan.value && props.span ? props.span.spanId : null));
watch(() => props.span, (span) => {
  if (!span) onSpan.value = false;
});

// ---- drafts: one per config, prefilled from my existing label for the current scope ----
const drafts = reactive<Record<string, { value: string; comment: string }>>({});

function mine(configId: string): AnnotationDto | undefined {
  return judgments.value.annotations.find((a) => a.configId === configId && a.annotator.id === myUserId.value && a.spanId === scopeSpanId.value);
}

watch(
  [configs, judgments, scopeSpanId],
  () => {
    for (const config of configs.value) {
      const existing = mine(config.id);
      drafts[config.id] = { value: existing?.value ?? "", comment: existing?.comment ?? "" };
    }
  },
  { immediate: true },
);

function isDirty(config: ScoreConfigDto): boolean {
  const draft = drafts[config.id];
  const existing = mine(config.id);
  if (!draft || draft.value === "") return false;
  return draft.value !== (existing?.value ?? "") || draft.comment.trim() !== (existing?.comment ?? "");
}

async function save(config: ScoreConfigDto) {
  const draft = drafts[config.id];
  if (!draft || draft.value === "") return;
  savingId.value = config.id;
  try {
    judgments.value = await traceApi.saveTraceAnnotation(props.traceId, {
      configId: config.id,
      value: draft.value,
      comment: draft.comment.trim() || null,
      spanId: scopeSpanId.value,
    });
  } catch (error) {
    notifyError(t("traceAnnotationsPanel.could_not_save_annotation"), error);
  } finally {
    savingId.value = null;
  }
}

async function retract(annotation: AnnotationDto) {
  try {
    const own = annotation.annotator.id === myUserId.value;
    await traceApi.retractTraceAnnotation(props.traceId, annotation.configId, { spanId: annotation.spanId, ...(own ? {} : { annotatorId: annotation.annotator.id }) });
    judgments.value = await traceApi.listTraceAnnotations(props.traceId);
  } catch (error) {
    notifyError(t("traceAnnotationsPanel.could_not_retract_annotation"), error);
  }
}

// ---- controls per data type ----
function choices(config: ScoreConfigDto): Array<{ value: string; label: string }> | null {
  if (config.dataType === "boolean") return [{ value: "true", label: t("common.yes") }, { value: "false", label: t("common.no") }];
  if (config.dataType === "categorical") return (config.categories ?? []).map((c) => ({ value: c.label, label: c.label }));
  return numericChoices(config)?.map((n) => ({ value: String(n), label: String(n) })) ?? null;
}

const canAct = (annotation: AnnotationDto) => annotation.annotator.id === myUserId.value || canModerate.value;
const authorOf = (annotation: AnnotationDto) => (annotation.annotator.id === myUserId.value ? t("traceAnnotationsPanel.you") : (annotation.annotator.name ?? t("traceAnnotationsPanel.former_member")));
const scopeOf = (annotation: AnnotationDto) => (annotation.spanId ? `span ${shortId(annotation.spanId)}` : "whole trace");
</script>

<template>
  <div class="annotations" data-testid="annotations-panel">
    <p v-if="loading" class="hint">{{ t("traceAnnotationsPanel.loading") }}</p>

    <template v-else>
      <div v-if="span" class="scope" role="group" :aria-label="t('traceAnnotationsPanel.what_to_annotate')">
        <SegmentedControl size="sm" :aria-label="t('traceAnnotationsPanel.annotate')" :options="SCOPE_OPTIONS" :model-value="onSpan ? 'span' : 'trace'" @update:model-value="onSpan = $event === 'span'" />
        <span class="hint span-name">{{ span.name }}</span>
      </div>

      <p v-if="queues.length" class="hint queues" data-testid="trace-queues">
        {{ tp("traceAnnotationsPanel.inQueue", queues.length) }}
        <router-link v-for="q in queues" :key="q.queueId" :to="{ name: 'annotation-queues' }" class="queue-chip">
          {{ q.queueName }} · {{ q.itemStatus === "skipped" ? t("traceAnnotationsPanel.unreviewable") : q.itemStatus }}<template v-if="q.archived">{{ " " + t("traceAnnotationsPanel.archived") }}</template>
        </router-link>
      </p>

      <p v-if="!configs.length" class="hint" data-testid="no-configs">
        {{ t("traceAnnotationsPanel.there_are_no_score_configs_yet") }}
        <template v-if="!canModerate">{{ t("traceAnnotationsPanel.ask_an_experiment_admin_to_create") }}</template>
      </p>
      <Button v-if="canModerate" size="sm" class="mt-new" data-testid="new-config" @click="showNewConfig = true">{{ t("traceAnnotationsPanel.new_score_config") }}</Button>
      <NewScoreConfigModal v-if="showNewConfig" :experiment-id="experimentId" @close="showNewConfig = false" @created="load" />

      <section v-for="config in configs" :key="config.id" class="config" data-testid="annotation-config">
        <div class="config-head">
          <span class="config-name">{{ config.name }}</span>
          <span v-if="mine(config.id)" class="mine-pill">{{ t("traceAnnotationsPanel.your_label_saved") }}</span>
        </div>
        <p v-if="config.description" class="hint">{{ config.description }}</p>

        <div class="controls" v-if="drafts[config.id]">
          <div v-if="choices(config)" class="choice-row">
            <SegmentedControl size="sm" class="choice-group" :options="choices(config)!.map((c) => ({ value: c.value, label: c.label, class: 'choice-btn' }))" :model-value="drafts[config.id]!.value" @update:model-value="drafts[config.id]!.value = $event as typeof drafts[string]['value']" />
          </div>
          <TextInput
            v-else
            v-model="drafts[config.id]!.value"
            type="number"
            step="any"
            :min="config.minValue ?? undefined"
            :max="config.maxValue ?? undefined"
            :placeholder="`${config.minValue} – ${config.maxValue}`"
            :aria-label="t('traceAnnotationsPanel.name_value', { name: config.name })" />
          <TextInput v-model="drafts[config.id]!.comment" :placeholder="t('traceAnnotationsPanel.comment_optional')" :aria-label="t('traceAnnotationsPanel.name_comment', { name: config.name })" maxlength="5000" />
          <Button variant="primary" :disabled="savingId === config.id || !isDirty(config)" @click="save(config)">{{ t("traceAnnotationsPanel.save") }}</Button>
        </div>
      </section>

      <section v-if="judgments.annotations.length" class="list" :aria-label="t('traceAnnotationsPanel.human_labels')">
        <h3>{{ t("traceAnnotationsPanel.human_labels") }}</h3>
        <ul>
          <li v-for="a in judgments.annotations" :key="`${a.configId}|${a.spanId}|${a.annotator.id}`" class="row" data-testid="annotation-row">
            <span class="row-name">{{ a.configName }}</span>
            <span class="row-value mono">{{ a.value }}</span>
            <span class="hint">{{ authorOf(a) }} · {{ scopeOf(a) }}</span>
            <span v-if="a.comment" class="row-comment">“{{ a.comment }}”</span>
            <Button class="push" variant="danger" size="sm" v-if="canAct(a)" @click="retract(a)">{{ t("traceAnnotationsPanel.retract") }}</Button>
          </li>
        </ul>
      </section>

      <section v-if="judgments.scores.length" class="list" :aria-label="t('traceAnnotationsPanel.automatic_scores')">
        <h3>{{ t("traceAnnotationsPanel.automatic_scores") }}</h3>
        <ul>
          <li v-for="(s, i) in judgments.scores" :key="i" class="row" data-testid="score-row">
            <span class="row-name">{{ s.name }}</span>
            <span class="row-value mono">{{ s.value }}</span>
            <span class="source-pill">{{ s.source }}</span>
            <span v-if="s.comment" class="row-comment">“{{ s.comment }}”</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.annotations {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.hint {
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
  margin: 0;
}
.span-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
}
.scope {
  display: flex;
  align-items: center;
  gap: 6px;
}
.config {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-radius: var(--mt-radius-lg);
  background: var(--mt-soft);
}
.config-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.config-name {
  font-weight: 700;
  font-size: var(--mt-fs-md);
}
.mine-pill,
.source-pill {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--mt-card);
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  font-weight: 600;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.choice-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.list h3 {
  margin: 0 0 6px;
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.list ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: var(--mt-radius-lg);
  background: var(--mt-soft);
  font-size: var(--mt-fs-md);
}
.row-name {
  font-weight: 600;
}
.row-value {
  font-weight: 700;
}
.row-comment {
  flex-basis: 100%;
  color: var(--mt-muted);
  font-style: italic;
}

.queues {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.queue-chip {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--mt-soft);
  color: var(--mt-ink);
  font-size: var(--mt-fs-sm);
  font-weight: 600;
  text-decoration: none;
}
.push { margin-left: auto; }
</style>
