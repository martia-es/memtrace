<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { AnnotationDto, TraceAnnotationsResponse, TraceQueueDto } from "@contract";
import { shortId } from "@/domain/format";
import { useTraceApi } from "../composables/useTraceApi";
import { PhTag } from "@phosphor-icons/vue";
import Button from "./Button.vue";
import Pill from "./Pill.vue";
import { t } from "../i18n";
import EmptyState from "./EmptyState.vue";

/**
 * Resumen de solo lectura de todo lo que la traza tiene asociado (ADR-037, ADR-039): etiquetas humanas,
 * evaluaciones automáticas (solo si la traza es item de un run) y colas de revisión. Se edita desde el modal Annotate; si una carga falla, su sección se omite.
 */
const props = defineProps<{ traceId: string; refreshKey?: number }>();
const emit = defineEmits<{ annotate: []; addToQueue: [] }>();
/** Los chips resumen van siempre en la fila de controles del panel; abierta, el detalle son tres columnas planas debajo. */
const open = ref(false);

const api = useTraceApi();
const judgments = ref<TraceAnnotationsResponse | null>(null);
const queues = ref<TraceQueueDto[] | null>(null);

async function load() {
  [judgments.value, queues.value] = await Promise.all([
    api.listTraceAnnotations(props.traceId).catch(() => null),
    api.listTraceQueues(props.traceId).then((r) => r.items).catch(() => null),
  ]);
}
watch(() => [props.traceId, props.refreshKey], () => void load(), { immediate: true });

const annotations = computed(() => judgments.value?.annotations ?? []);
const scores = computed(() => judgments.value?.scores ?? []);
const authorOf = (a: AnnotationDto) => a.annotator.name ?? t("traceSummaryPanel.former_member");
const scopeOf = (a: AnnotationDto) => (a.spanId ? `span ${shortId(a.spanId)}` : null);
const labelsChip = computed(() => (annotations.value.length ? t("traceSummaryPanel.n_labels", { n: annotations.value.length }) : t("traceSummaryPanel.no_labels")));
const queuesChip = computed(() => (queues.value?.length ? t("traceSummaryPanel.n_queues", { n: queues.value.length }) : t("traceSummaryPanel.not_in_a_queue")));
const queueStatus = (q: TraceQueueDto) => (q.itemStatus === "skipped" ? "unreviewable" : q.itemStatus);
</script>

<template>
  <div class="summary" role="group" :aria-label="t('traceSummaryPanel.trace_summary')" data-testid="trace-summary">
    <span class="head">
      <PhTag :size="15" aria-hidden="true" />
      <Pill v-if="judgments">{{ labelsChip }}</Pill>
      <Pill v-if="queues">{{ queuesChip }}</Pill>
      <Pill v-if="scores.length" tone="accent" outline>{{ t("traceSummaryPanel.n_evaluations", { n: scores.length }) }}</Pill>
      <Button variant="link" size="sm" :aria-expanded="open" :title="t('threadDrawer.labels_and_queues')" data-testid="drawer-summary-toggle" @click="open = !open">{{ open ? t("threadDrawer.hide") : t("threadDrawer.show") }}</Button>
    </span>
    <div v-if="open" class="cols">
      <section v-if="judgments" class="col" :aria-label="t('traceSummaryPanel.human_labels')">
        <h2>{{ t("traceSummaryPanel.human_labels") }}</h2>
        <EmptyState v-if="!annotations.length" variant="compact" icon="label" data-testid="trace-not-annotated">{{ t("traceSummaryPanel.not_annotated_yet") }}</EmptyState>
        <ul v-else>
          <li v-for="a in annotations" :key="`${a.configId}|${a.spanId}|${a.annotator.id}`" data-testid="trace-label">
            <div class="line">
              <span class="name">{{ a.configName }}</span>
              <span class="value mono">{{ a.value }}</span>
            </div>
            <span class="by">{{ authorOf(a) }}<template v-if="scopeOf(a)"> · {{ scopeOf(a) }}</template></span>
            <span v-if="a.comment" class="comment">“{{ a.comment }}”</span>
          </li>
        </ul>
        <Button variant="link" size="sm" data-testid="summary-annotate" @click="emit('annotate')">+ {{ t("threadDrawer.annotate") }}</Button>
      </section>

      <section v-if="queues" class="col" :aria-label="t('traceSummaryPanel.review_queues')">
        <h2>{{ t("traceSummaryPanel.review_queues") }}</h2>
        <EmptyState v-if="!queues.length" variant="compact" icon="rate_review" data-testid="trace-no-queues">{{ t("traceSummaryPanel.not_in_any_queue") }}</EmptyState>
        <ul v-else>
          <li v-for="q in queues" :key="q.queueId" data-testid="trace-queue">
            <div class="line">
              <router-link :to="{ name: 'annotation-queues' }" class="name link">{{ q.queueName }}</router-link>
              <span class="value">{{ queueStatus(q) }}</span>
            </div>
            <span v-if="q.archived" class="by">{{ t("traceSummaryPanel.archived") }}</span>
          </li>
        </ul>
        <Button variant="link" size="sm" data-testid="summary-add-to-queue" @click="emit('addToQueue')">+ {{ t("threadDrawer.add_to_queue") }}</Button>
      </section>

      <section v-if="scores.length" class="col" :aria-label="t('traceSummaryPanel.automatic_evaluations')">
        <h2>{{ t("traceSummaryPanel.evaluations") }}</h2>
        <ul>
          <li v-for="(s, i) in scores" :key="i" data-testid="trace-score">
            <div class="line">
              <span class="name">{{ s.name }}</span>
              <span class="value mono">{{ s.value }}</span>
            </div>
            <span class="by">{{ s.source }}</span>
            <span v-if="s.comment" class="comment">“{{ s.comment }}”</span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* Sin caja propia: los chips quedan en la fila de controles del panel y el detalle ocupa su propia línea debajo. */
.summary { display: contents; }
.head { display: inline-flex; align-items: center; gap: 6px; min-width: 0; color: var(--mt-muted); }
.cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px 0;
  order: 99;
  flex: 1 0 100%;
  box-sizing: border-box;
  padding: 10px 0 12px;
  max-height: 40vh;
  overflow: auto;
}
.col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  padding: 0 24px;
  border-left: 1px solid var(--mt-line);
}
.col:first-child { padding-left: 0; border-left: 0; }
h2 {
  margin: 0;
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.empty {
  margin: 0;
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
li {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--mt-fs-md);
}
.line {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}
.name {
  font-weight: 700;
  overflow-wrap: anywhere;
}
.link {
  color: var(--mt-accent-text);
  text-decoration: none;
}
.value {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--mt-accent-tint);
  color: var(--mt-accent-text);
  font-weight: 700;
  white-space: nowrap;
}
.by,
.comment {
  color: var(--mt-muted);
  overflow-wrap: anywhere;
}
</style>
