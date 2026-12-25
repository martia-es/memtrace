<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useQuasar } from "quasar";
import type { AnnotationQueueDetailResponse, PromotionSkipReasonDto, QueueResultItemDto } from "@contract";
import { BOARD_COLUMNS, columnOf, groupByColumn, isMyTurn, needsMe, type BoardColumn } from "@/domain/queue-board";
import { countSkipReasons, promotionBatches } from "@/domain/queue-promotion";
import { lazyMessages } from "@/domain/translate";
import { useAsync } from "../../composables/useAsync";
import { useTraceApi } from "../../composables/useTraceApi";
import Button from "../Button.vue";
import Card from "../Card.vue";
import SegmentedControl from "../SegmentedControl.vue";
import Select from "../Select.vue";
import QueueCard from "./QueueCard.vue";
import QueueProgressBar from "./QueueProgressBar.vue";
import { t, tp } from "../../i18n";

/** Tablero de una cola: cada conversación en la columna de su estado real y, al marcar varias listas, el envío a un dataset. */
const props = defineProps<{ queue: AnnotationQueueDetailResponse; rows: QueueResultItemDto[]; userId: string | null; images: Map<string, string | null> }>();
const emit = defineEmits<{ open: [row: QueueResultItemDto]; changed: [] }>();

const REASONS: Record<PromotionSkipReasonDto, string> = lazyMessages({
  already_promoted: "queueResults.already_in_the_dataset",
  no_content: "queueResults.no_input_saved",
  not_found: "queueResults.not_found",
  ambiguous_label: "queueResults.reviewers_disagree",
  unsupported_label: "queueResults.label_is_not_a_reference_answer",
});

const api = useTraceApi();
const $q = useQuasar();
const datasets = useAsync((signal) => api.listDatasets(signal));
void datasets.run();

const scope = ref<"all" | "mine">("all");
const scopeOptions = computed(() => [
  { value: "all", label: t("queueBoard.everything"), testid: "scope-all" },
  { value: "mine", label: t("queueBoard.only_mine"), testid: "scope-mine" },
]);
const reviewerIds = computed(() => (props.queue.archivedAt ? [] : props.queue.reviewerIds));
const groups = computed(() => groupByColumn(scope.value === "mine" ? props.rows.filter((r) => needsMe(r, props.userId, reviewerIds.value)) : props.rows));
const inDataset = computed(() => props.rows.filter((r) => columnOf(r) === "in_dataset").length);

// estas dos columnas solo ocupan sitio cuando tienen algo
const OPTIONAL: BoardColumn[] = ["reviewed", "unreviewable"];
const columns = computed(() => BOARD_COLUMNS.filter((c) => !OPTIONAL.includes(c) || groups.value[c].length));
const showUnreviewable = ref(false);
const folded = (c: BoardColumn) => c === "unreviewable" && !showUnreviewable.value;

const selected = reactive(new Set<string>());
const chosen = computed(() => props.rows.filter((r) => selected.has(r.id) && columnOf(r) === "ready"));
function toggle(row: QueueResultItemDto) {
  if (!selected.delete(row.id)) selected.add(row.id);
}

const REPLY = "__reply";
const datasetId = ref<string | null>(null);
const referenceId = ref("");
const datasetOptions = computed(() => (datasets.data.value?.items ?? []).map((d) => ({ label: d.name, value: d.id })));
const categorical = computed(() => props.queue.configs.filter((c) => c.dataType === "categorical" && !c.archivedAt));
const referenceOptions = computed(() => [
  { label: t("queueBoard.ref_typed"), value: "" },
  { label: t("queueBoard.ref_reply"), value: REPLY },
  ...categorical.value.map((c) => ({ label: t("queueBoard.ref_label", { name: c.name }), value: c.id })),
]);
const useReply = computed(() => referenceId.value === REPLY);
const reference = computed(() => categorical.value.find((c) => c.id === referenceId.value));
const help = computed(() => {
  if (!datasetId.value) return t("queueBoard.no_dataset_yet");
  if (useReply.value) return t("queueResults.rows_where_you_typed_a_correct");
  if (reference.value) return t("queueResults.rows_where_you_typed_a_correct2", { name: reference.value.name });
  return t("queueResults.only_the_correct_answers_you_typed");
});

const busy = ref(false);
async function promote() {
  if (!datasetId.value) return;
  busy.value = true;
  let added = 0;
  const skipped: Array<{ reason: PromotionSkipReasonDto }> = [];
  try {
    for (const body of promotionBatches(chosen.value, reference.value, props.queue.id, useReply.value)) {
      const result = await api.promoteTracesToDataset(datasetId.value, body);
      added += result.added.length;
      skipped.push(...result.skipped);
    }
    const detail = Object.entries(countSkipReasons(skipped)).map(([reason, n]) => `${n} ${REASONS[reason as PromotionSkipReasonDto]}`).join(", ");
    $q.notify({ message: `${tp("queueResults.itemsAdded", added)}${detail ? ` · ${t("queueResults.skipped_detail", { detail })}` : ""}`, color: added ? "positive" : "warning", timeout: 6000 });
    selected.clear();
  } catch (error) {
    const partial = added ? ` (${t("queueResults.count_already_added", { count: added })})` : "";
    $q.notify({ message: `${t("queueResults.could_not_add_to_the_dataset")}${partial}: ${error instanceof Error ? error.message : String(error)}`, color: "negative", timeout: 5000 });
  } finally {
    busy.value = false;
    emit("changed");
  }
}
</script>

<template>
  <div class="board-wrap">
    <div class="toolbar">
      <SegmentedControl v-model="scope" :options="scopeOptions" :aria-label="t('queueBoard.cards_to_show')" />
      <div class="progress" data-testid="dataset-progress">
        <strong>{{ t("queueBoard.in_dataset_of_total", { done: inDataset, total: rows.length }) }}</strong>
        <QueueProgressBar class="progress-bar" :done="inDataset" :total="rows.length" :label="t('queueBoard.in_dataset')" />
      </div>
    </div>

    <div class="board" :aria-label="t('queueBoard.board_label')" role="group" data-testid="queue-board">
      <section v-for="c in columns" :key="c" class="column" :class="[c, { folded: folded(c) }]" :aria-label="t(`queueBoard.${c}`)" :data-testid="`column-${c}`">
        <header>
          <span class="dot" aria-hidden="true" />
          <h2>{{ t(`queueBoard.${c}`) }}</h2>
          <span class="count" data-testid="column-count">{{ groups[c].length }}</span>
        </header>
        <Button v-if="c === 'unreviewable'" size="sm" :aria-expanded="showUnreviewable" data-testid="toggle-unreviewable" @click="showUnreviewable = !showUnreviewable">{{ showUnreviewable ? t("queueBoard.hide") : t("conversationThread.show") }}</Button>
        <template v-if="!folded(c)">
          <QueueCard
            v-for="row in groups[c]"
            :key="row.id"
            :row="row"
            :configs="queue.configs"
            :images="images"
            :required="queue.requiredAnnotations"
            :my-turn="isMyTurn(row, userId, reviewerIds)"
            :selected="selected.has(row.id) && c === 'ready'"
            @open="emit('open', row)"
            @toggle="toggle(row)" />
          <p v-if="!groups[c].length" class="empty">{{ t("queueBoard.empty_column") }}</p>
        </template>
      </section>
    </div>

    <Card v-if="chosen.length" padding="sm" gap="sm" class="promote" data-testid="promote-bar">
      <div class="promote-row">
        <strong>{{ t("queueResults.count_selected", { count: chosen.length }) }}</strong>
        <label>{{ t("queueResults.dataset") }} <Select v-model="datasetId" :options="datasetOptions" :placeholder="t('queueResults.choose_a_dataset')" :aria-label="t('queueResults.dataset')" data-testid="promote-dataset" /></label>
        <label>{{ t("queueBoard.expected_output") }} <Select v-model="referenceId" :options="referenceOptions" :aria-label="t('queueBoard.expected_output')" data-testid="promote-config" /></label>
        <span class="promote-actions">
          <Button :disabled="busy" data-testid="promote-clear" @click="selected.clear()">{{ t("queueBoard.clear") }}</Button>
          <Button variant="primary" :disabled="!datasetId" :loading="busy" data-testid="promote-run" @click="promote">{{ tp("queueBoard.add_count", chosen.length) }}</Button>
        </span>
      </div>
      <p class="empty" data-testid="promote-help">{{ help }} {{ t("queueBoard.version_note") }}</p>
    </Card>
  </div>
</template>

<style scoped>
.board-wrap { flex: 1 0 auto; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; }
.progress { display: flex; align-items: center; gap: 16px; font-size: var(--mt-fs-md); }
.progress-bar { width: 220px; }
.board { flex: 1; display: flex; align-items: flex-start; gap: 12px; overflow-x: auto; }
.column { flex: 1 1 0; min-width: 150px; box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: var(--mt-radius-lg); background: var(--mt-soft); }
.column.folded { flex: 0 0 auto; min-width: 0; }
.column header { display: flex; align-items: center; gap: 8px; }
.column h2 { margin: 0; font-size: var(--mt-fs-read); line-height: 1.4; font-weight: 800; }
.count { margin-left: auto; color: var(--mt-muted); font-weight: 700; }
.dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--mt-faint); }
.decide .dot { background: var(--mt-err); }
.ready .dot { background: var(--mt-accent); }
.in_dataset .dot { background: var(--mt-ok); }
.empty { margin: 0; color: var(--mt-muted); font-size: var(--mt-fs-md); }
.promote { position: sticky; bottom: 0; z-index: 2; }
.promote-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; font-size: var(--mt-fs-md); }
.promote-row label { display: flex; align-items: center; gap: 8px; min-width: 0; font-weight: 700; white-space: nowrap; }
.promote-actions { display: flex; gap: 8px; margin-left: auto; }
@media (max-width: 900px) {
  .board { flex-direction: column; align-items: stretch; overflow-x: visible; }
  .column, .column.folded { flex: none; min-width: 0; }
  .progress { flex: 1 1 100%; }
  .progress-bar { flex: 1; width: auto; }
  .promote-row label { flex: 1 1 100%; flex-wrap: wrap; }
}
/* en el móvil la barra no puede tapar las tarjetas: se queda en lo imprescindible */
@media (max-width: 600px) { .promote .empty { display: none; } }
</style>
