<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { QueueResultItemDto, QueueResultsResponse } from "@contract";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import { isMyTurn } from "@/domain/queue-board";
import AddTracesToQueueModal from "../components/AddTracesToQueueModal.vue";
import Button from "../components/Button.vue";
import Card from "../components/Card.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import QueueBoard from "../components/queue/QueueBoard.vue";
import QueueItemPanel from "../components/queue/QueueItemPanel.vue";
import QueueProgressBar from "../components/queue/QueueProgressBar.vue";
import QueueSettingsPanel from "../components/queue/QueueSettingsPanel.vue";
import QueueSummaryPanel from "../components/queue/QueueSummaryPanel.vue";
import { useAsync } from "../composables/useAsync";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useIsCompact } from "../composables/useIsCompact";
import { hasPermission } from "../composables/usePermissions";
import { useTraceApi } from "../composables/useTraceApi";
import { describeScale } from "../score-config-form";
import { t } from "../i18n";

/**
 * Una cola de revisión a pantalla completa. Quien decide (`queue:curate`) ve el tablero; quien solo revisa ve su
 * progreso, las instrucciones y la rúbrica, nunca las respuestas de los demás.
 */
const props = defineProps<{ queueId: string }>();

const api = useTraceApi();
const identityApi = useIdentityApi();
const route = useRoute();
const router = useRouter();
const experimentId = computed(() => route.params.experimentId as string);
const experiment = inject(CURRENT_EXPERIMENT, computed(() => null));
const canManage = computed(() => hasPermission(experiment.value, "queue:manage"));
const canCurate = computed(() => hasPermission(experiment.value, "queue:curate"));

const PAGE = 200;
async function allResults(signal: AbortSignal): Promise<QueueResultsResponse> {
  const first = await api.getQueueResults(props.queueId, { limit: PAGE }, signal);
  const items = [...first.items];
  while (items.length < first.total) {
    const next = await api.getQueueResults(props.queueId, { limit: PAGE, offset: items.length }, signal);
    if (!next.items.length) break;
    items.push(...next.items);
  }
  return { ...first, items };
}

const queue = useAsync((signal) => api.getAnnotationQueue(props.queueId, signal));
const results = useAsync(allResults);
const me = useAsync(() => identityApi.getMe());
// solo para las fotos de los revisores: si falla, se ven sus iniciales
const queues = useAsync((signal) => api.listAnnotationQueues(true, signal));
// primero los resultados: al leerlos el API saca lo caducado, y el progreso debe contarlo ya sin eso
const reload = async () => {
  if (canCurate.value) await results.run();
  await queue.run();
};
void reload();
void me.run();
if (canCurate.value) void queues.run();

const rows = computed(() => results.data.value?.items ?? []);
const userId = computed(() => me.data.value?.id ?? null);
const images = computed(() => new Map((queues.data.value?.items ?? []).flatMap((q) => q.assignedReviewers.map((r) => [r.userId, r.image] as const))));
const hasRunItems = computed(() => rows.value.some((r) => r.targetType === "run_item"));
const error = computed(() => queue.error.value ?? (canCurate.value ? results.error.value : null));
const progress = computed(() => queue.data.value?.progress ?? { pending: 0, completed: 0, skipped: 0 });
const total = computed(() => progress.value.pending + progress.value.completed + progress.value.skipped);
const canReview = computed(() => !!queue.data.value && !queue.data.value.archivedAt && !!userId.value && queue.data.value.reviewerIds.includes(userId.value) && progress.value.pending > 0);

const panel = ref<"summary" | "settings" | null>(null);
const adding = ref(false);
const actions = computed(() =>
  !canCurate.value || !queue.data.value
    ? []
    : [
        ...(queue.data.value.archivedAt ? [] : [{ testid: "queue-add-traces", label: t("annotationQueuesPage.add_traces"), run: () => (adding.value = true) }]),
        { testid: "queue-open-summary", label: t("queueDetailModal.summary"), run: () => (panel.value = "summary") },
        { testid: "queue-open-settings", label: t("common.settings"), run: () => (panel.value = "settings") },
      ],
);
// en el móvil no caben junto al título: bajan a la página
const narrow = useIsCompact();

// la conversación abierta vive en la URL: se puede recargar o compartir
const opened = computed(() => rows.value.find((r) => r.id === route.query.item));
const setItem = (item: string | undefined) => void router.replace({ query: { ...route.query, item } });
const review = () => void router.push({ name: "annotation-queue-review", params: { experimentId: experimentId.value, queueId: props.queueId } });
function open(row: QueueResultItemDto) {
  if (queue.data.value && !queue.data.value.archivedAt && isMyTurn(row, userId.value, queue.data.value.reviewerIds)) review();
  else setItem(row.id);
}
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: 'Review', to: { name: 'annotation-queues', params: { experimentId } } }, { label: '' }]" :title="queue.data.value?.name ?? t('queueDetailModal.queue')">
      <template v-if="!narrow">
        <Button v-for="a in actions" :key="a.testid" size="sm" :data-testid="a.testid" @click="a.run">{{ a.label }}</Button>
      </template>
    </PageHeader>
    <div v-if="narrow && actions.length" class="actions">
      <Button v-for="a in actions" :key="a.testid" size="sm" :data-testid="a.testid" @click="a.run">{{ a.label }}</Button>
    </div>

    <ErrorBanner v-if="error" :error="error" @retry="reload()" />
    <LoadingState v-else-if="!queue.data.value || (canCurate && !results.data.value)" size="lg" />

    <template v-else-if="canCurate">
      <EmptyState v-if="!rows.length" variant="page" icon="rate_review" :title="t('queueResults.no_items_in_this_queue_yet')" data-testid="queue-empty">
        <template v-if="!queue.data.value.archivedAt" #actions><Button variant="primary" @click="adding = true">{{ t("annotationQueuesPage.add_traces") }}</Button></template>
      </EmptyState>
      <QueueBoard v-else :queue="queue.data.value" :rows="rows" :user-id="userId" :images="images" @open="open" @changed="reload()" />
    </template>

    <Card v-else class="reviewer" padding="lg" gap="md" data-testid="reviewer-view">
      <section>
        <h2>{{ t("queueDetailModal.progress") }}</h2>
        <QueueProgressBar :done="progress.completed" :total="total" :label="t('queueDetailModal.progress')" />
        <p class="muted">{{ t("queueDetailModal.completed_completed_pending_pending_skip", { ...progress }) }}</p>
      </section>
      <section v-if="queue.data.value.instructions">
        <h2>{{ t("queueBoard.instructions") }}</h2>
        <p class="instructions">{{ queue.data.value.instructions }}</p>
      </section>
      <section>
        <h2>{{ t("queueDetailModal.rubric") }}</h2>
        <ul>
          <li v-for="c in queue.data.value.configs" :key="c.id">
            <strong>{{ c.name }}</strong> <span class="muted">{{ describeScale(c) }}</span>
            <Pill v-if="queue.data.value.rubric.find((r) => r.configId === c.id)?.required">{{ t("queueDetailModal.required") }}</Pill>
          </li>
        </ul>
      </section>
      <div><Button v-if="canReview" variant="primary" data-testid="start-review" @click="review">{{ t("queueBoard.review") }}</Button><p v-else class="muted">{{ t("queueBoard.nothing_left") }}</p></div>
    </Card>

    <QueueItemPanel v-if="opened && queue.data.value" :key="opened.id" :queue-id="queueId" :row="opened" :configs="queue.data.value.configs" :images="images" @close="setItem(undefined)" @saved="reload()" />
    <template v-if="queue.data.value && canCurate">
      <QueueSummaryPanel v-if="panel === 'summary'" :queue="queue.data.value" :has-run-items="hasRunItems" @close="panel = null" />
      <QueueSettingsPanel v-if="panel === 'settings'" :queue="queue.data.value" :rows="rows" :can-manage="canManage" @close="panel = null" @changed="reload()" />
      <AddTracesToQueueModal v-if="adding" :queue="queue.data.value" @close="adding = false" @added="reload()" />
    </template>
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 16px; padding: 16px 24px; overflow: auto; background: var(--mt-bg); }
.page > * { flex-shrink: 0; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.reviewer { width: 100%; max-width: 720px; font-size: var(--mt-fs-md); }
.reviewer h2 { margin: 0 0 8px; font-size: var(--mt-fs-read); line-height: 1.4; font-weight: 800; }
.muted { margin: 6px 0 0; color: var(--mt-muted); }
.instructions { margin: 0; white-space: pre-wrap; }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 6px 0; }
li .muted { margin: 0; }
@media (max-width: 600px) { .page { padding: 12px; } }
</style>
