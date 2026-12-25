<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { useQuasar } from "quasar";
import type { AnnotationQueueDetailResponse, QueueResultItemDto, ReviewerCandidatesResponse } from "@contract";
import { shortId } from "@/domain/format";
import { columnOf } from "@/domain/queue-board";
import { useTraceApi } from "../../composables/useTraceApi";
import { describeScale } from "../../score-config-form";
import Button from "../Button.vue";
import Checkbox from "../Checkbox.vue";
import Pill from "../Pill.vue";
import SideDrawer from "../SideDrawer.vue";
import TextInput from "../TextInput.vue";
import { t } from "../../i18n";

/** Ajustes de una cola: revisiones por item, quién puede anotar (ADR-051), rúbrica e items que se retiran del reparto. */
const props = defineProps<{ queue: AnnotationQueueDetailResponse; rows: QueueResultItemDto[]; canManage: boolean }>();
const emit = defineEmits<{ close: []; changed: [] }>();

const api = useTraceApi();
const route = useRoute();
const $q = useQuasar();
const experimentId = computed(() => route.params.experimentId as string);
function notifyError(action: string, error: unknown) {
  $q.notify({ message: `${action}: ${error instanceof Error ? error.message : String(error)}`, color: "negative", timeout: 4000 });
}

const required = ref<number | null>(null);
const members = ref<ReviewerCandidatesResponse["candidates"]>([]);
const assigned = ref<string[] | null>(null);
if (props.canManage) {
  api
    .listReviewerCandidates()
    .then((r) => (members.value = r.candidates))
    .catch((error) => notifyError(t("queueDetailModal.could_not_load_members"), error));
}
const reviewers = computed(() => assigned.value ?? props.queue.reviewerIds);
const reviewersChanged = computed(() => reviewers.value.length !== props.queue.reviewerIds.length || reviewers.value.some((id) => !props.queue.reviewerIds.includes(id)));

async function saveRequired() {
  if (required.value === null) return;
  try {
    await api.updateAnnotationQueue(props.queue.id, { requiredAnnotations: required.value });
    required.value = null;
    emit("changed");
  } catch (error) {
    notifyError(t("queueDetailModal.could_not_update_the_queue"), error);
  }
}
async function saveReviewers() {
  if (assigned.value === null) return;
  try {
    await api.updateAnnotationQueue(props.queue.id, { reviewerIds: assigned.value });
    assigned.value = null;
    emit("changed");
  } catch (error) {
    notifyError(t("queueDetailModal.could_not_update_the_reviewers"), error);
  }
}
async function markUnreviewable(row: QueueResultItemDto) {
  try {
    await api.markAnnotationQueueItemUnreviewable(props.queue.id, row.id);
    emit("changed");
  } catch (error) {
    notifyError(t("queueDetailModal.could_not_mark_the_item"), error);
  }
}
const label = (row: QueueResultItemDto) => row.question ?? (row.traceId ? t("queueResults.trace_id", { id: shortId(row.traceId) }) : t("queueResults.run_id_item_index", { id: shortId(row.datasetRunId ?? ""), index: row.itemIndex }));
const link = (row: QueueResultItemDto) => (row.traceId ? { name: "trace", params: { experimentId: experimentId.value, traceId: row.traceId } } : { name: "runs", params: { experimentId: experimentId.value } });
</script>

<template>
  <SideDrawer :title="t('common.settings')" :initial-width="560" @close="emit('close')">
    <div class="queue-panel" data-testid="queue-settings">
      <section v-if="canManage">
        <h3>{{ t("queueDetailModal.reviews_required_per_item2") }}</h3>
        <div class="row">
          <TextInput :model-value="required ?? queue.requiredAnnotations" type="number" min="1" max="10" :aria-label="t('queueDetailModal.reviews_required_per_item2')" @input="required = Number(($event.target as HTMLInputElement).value)" />
          <Button size="sm" :disabled="required === null || required === queue.requiredAnnotations" data-testid="save-required" @click="saveRequired">{{ t("queueDetailModal.apply") }}</Button>
        </div>
        <p class="muted">{{ t("queueDetailModal.raising_it_reopens_items_that_were") }}</p>
      </section>
      <section v-if="canManage">
        <h3>{{ t("queueDetailModal.who_can_annotate") }}</h3>
        <p class="muted">{{ t("queueDetailModal.only_these_people_can_pull_and") }}</p>
        <Checkbox v-for="m in members" :key="m.userId" class="row" :model-value="reviewers" :value="m.userId" @update:model-value="assigned = $event as string[]"> {{ m.name ?? m.email }} <span class="muted">{{ m.email }}</span></Checkbox>
        <div class="row"><Button size="sm" :disabled="!reviewersChanged || !reviewers.length" data-testid="save-reviewers" @click="saveReviewers">{{ t("queueDetailModal.apply") }}</Button></div>
        <p v-if="reviewers.length < queue.requiredAnnotations" class="muted">{{ t("queueDetailModal.at_least_count_reviewers_are_needed", { count: queue.requiredAnnotations }) }}</p>
      </section>
      <section>
        <h3>{{ t("queueDetailModal.rubric") }}</h3>
        <ul>
          <li v-for="c in queue.configs" :key="c.id">
            <strong>{{ c.name }}</strong> <span class="muted">{{ describeScale(c) }}</span>
            <Pill v-if="queue.rubric.find((r) => r.configId === c.id)?.required">{{ t("queueDetailModal.required") }}</Pill>
            <Pill v-if="c.archivedAt" tone="warn">{{ t("queueDetailModal.archived") }}</Pill>
          </li>
        </ul>
      </section>
      <section>
        <h3>{{ t("queueBoard.conversations") }}</h3>
        <p v-if="!rows.length" class="muted">{{ t("queueResults.no_items_in_this_queue_yet") }}</p>
        <ul v-else>
          <li v-for="row in rows" :key="row.id" data-testid="queue-item-row">
            <router-link :to="link(row)" class="name">{{ label(row) }}</router-link>
            <Pill>{{ t(`queueBoard.${columnOf(row)}`) }}</Pill>
            <Button v-if="canManage && row.status !== 'skipped'" class="push" size="sm" @click="markUnreviewable(row)">{{ t("queueDetailModal.mark_unreviewable") }}</Button>
          </li>
        </ul>
      </section>
    </div>
  </SideDrawer>
</template>

<style scoped src="./queue-panel.css"></style>
<style scoped>
.name { overflow-wrap: anywhere; }
</style>
