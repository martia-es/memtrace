<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { AnnotationDto, TraceAnnotationsResponse, TraceQueueDto } from "@contract";
import { shortId } from "@/domain/format";
import { useTraceApi } from "../composables/useTraceApi";
import { PhTag } from "@phosphor-icons/vue";
import Button from "./Button.vue";
import Disclosure from "./Disclosure.vue";
import Pill from "./Pill.vue";
import { t } from "../i18n";

/**
 * Resumen de solo lectura de todo lo que la traza tiene asociado (ADR-037, ADR-039): etiquetas humanas,
 * evaluaciones automáticas (solo si la traza es item de un run) y colas de revisión. Se edita desde el modal Annotate; si una carga falla, su sección se omite.
 */
const props = defineProps<{ traceId: string; refreshKey?: number }>();
const emit = defineEmits<{ annotate: []; addToQueue: [] }>();
/** Cerrada es una franja de una línea con chips resumen; abierta, tres columnas planas. */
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
  <aside class="summary" :aria-label="t('traceSummaryPanel.trace_summary')" data-testid="trace-summary">
    <Disclosure class="strip" :open="open" toggle-testid="drawer-summary-toggle" @toggle="open = !open">
      <template #head>
        <span class="head">
          <span class="title"><PhTag :size="15" aria-hidden="true" />{{ t("threadDrawer.labels_and_queues") }}</span>
          <template v-if="!open">
            <Pill v-if="judgments">{{ labelsChip }}</Pill>
            <Pill v-if="queues">{{ queuesChip }}</Pill>
            <Pill v-if="scores.length" tone="accent" outline>{{ t("traceSummaryPanel.n_evaluations", { n: scores.length }) }}</Pill>
          </template>
          <span class="grow" />
          <span class="toggle">{{ open ? t("threadDrawer.hide") : t("threadDrawer.show") }}</span>
        </span>
      </template>
    <div v-if="open" class="cols">
      <section v-if="judgments" class="col" :aria-label="t('traceSummaryPanel.human_labels')">
        <h2>{{ t("traceSummaryPanel.human_labels") }}</h2>
        <p v-if="!annotations.length" class="empty" data-testid="trace-not-annotated">{{ t("traceSummaryPanel.not_annotated_yet") }}</p>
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
        <p v-if="!queues.length" class="empty" data-testid="trace-no-queues">{{ t("traceSummaryPanel.not_in_any_queue") }}</p>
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
    </Disclosure>
  </aside>
</template>

<style scoped>
.summary {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
.strip { border-bottom: 0; background: var(--mt-bg); }
.strip :deep(.martia-fold__head) { align-items: center; height: 44px; padding: 0 18px; }
.strip :deep(.martia-fold__head > :last-child) { flex: 1; min-width: 0; }
.head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.title { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; }
.grow { flex: 1; }
.toggle { font-size: 12px; font-weight: 700; color: var(--mt-accent-text); }
.cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px 0;
  padding: 14px 18px 16px 44px;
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
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.empty {
  margin: 0;
  color: var(--mt-muted);
  font-size: 12.5px;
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
  font-size: 12.5px;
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
