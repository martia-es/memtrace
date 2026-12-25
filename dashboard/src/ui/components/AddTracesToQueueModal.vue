<script setup lang="ts">
import { reactive, ref } from "vue";
import { useQuasar } from "quasar";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Checkbox from "./Checkbox.vue";
import Modal from "./Modal.vue";
import Select from "./Select.vue";
import TextInput from "./TextInput.vue";
import { t } from "../i18n";

/** Añade a una cola las trazas que cumplen un filtro. Es una foto: la cola guarda sus ids, no sigue el tráfico nuevo. */
const props = defineProps<{ queue: { id: string; name: string } }>();
const emit = defineEmits<{ close: []; added: [] }>();

const api = useTraceApi();
const $q = useQuasar();
function notifyError(action: string, error: unknown) {
  $q.notify({ message: `${action}: ${error instanceof Error ? error.message : String(error)}`, color: "negative", timeout: 4000 });
}

const filter = reactive({ status: "" as "" | "ok" | "error", hasErrors: false, minDurationMs: null as number | null, hours: 24, limit: 100, random: false });
const adding = ref(false);

async function addByFilter() {
  adding.value = true;
  try {
    const to = new Date();
    const from = new Date(to.getTime() - filter.hours * 3_600_000);
    const result = await api.addAnnotationQueueItems(props.queue.id, {
      fromFilter: {
        from: from.toISOString(),
        to: to.toISOString(),
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.hasErrors ? { hasErrors: true } : {}),
        ...(filter.minDurationMs ? { minDurationMs: filter.minDurationMs } : {}),
        ...(filter.random ? { sample: { size: filter.limit } } : { limit: filter.limit }),
      },
    });
    const note = result.sample?.truncated ? ` ${t("annotationQueuesPage.sampled_from_the_count_most_recent", { count: result.sample.poolSize })}` : "";
    $q.notify({ message: `${t("annotationQueuesPage.count_added", { count: result.added })}${result.duplicates ? `, ${t("annotationQueuesPage.count_already_in_the_queue", { count: result.duplicates })}` : ""}${note}`, color: "positive", timeout: 3500 });
    emit("added");
    emit("close");
  } catch (error) {
    notifyError(t("annotationQueuesPage.could_not_add_traces"), error);
  } finally {
    adding.value = false;
  }
}
const STATUS_OPTIONS: { label: string; value: "" | "ok" | "error" }[] = [
  { get label() { return t("annotationQueuesPage.any"); }, value: "" },
  { get label() { return t("annotationQueuesPage.ok"); }, value: "ok" },
  { get label() { return t("annotationQueuesPage.error"); }, value: "error" },
];
</script>

<template>
  <Modal :title="t('annotationQueuesPage.add_traces_to_name', { name: queue.name })" @close="emit('close')">
    <form class="modal-form" @submit.prevent="addByFilter">
      <p class="muted">{{ t("annotationQueuesPage.adds_the_traces_that_match") + " " }}<em>{{ t("annotationQueuesPage.now") }}</em>{{ t("annotationQueuesPage.the_queue_keeps_their_ids_it") }}</p>
      <label class="inline">{{ t("annotationQueuesPage.last") + " " }}<TextInput v-model="filter.hours" type="number" min="1" max="720" :aria-label="t('annotationQueuesPage.hours2')" />{{ " " + t("annotationQueuesPage.hours") }}</label>
      <label class="inline">
        {{ t("annotationQueuesPage.root_status") }}
        <Select v-model="filter.status" :options="STATUS_OPTIONS" :aria-label="t('annotationQueuesPage.root_status')" />
      </label>
      <Checkbox class="inline" v-model="filter.hasErrors">{{ " " + t("annotationQueuesPage.only_traces_with_a_failed_span") }}</Checkbox>
      <label class="inline">{{ t("annotationQueuesPage.slower_than_ms") + " " }}<TextInput v-model="filter.minDurationMs" type="number" min="0" :aria-label="t('annotationQueuesPage.minimum_duration')" /></label>
      <label class="inline">{{ filter.random ? t("annotationQueuesPage.sample_of") : t("annotationQueuesPage.at_most") }} <TextInput v-model="filter.limit" type="number" min="1" max="500" :aria-label="t('annotationQueuesPage.limit')" />{{ " " + t("annotationQueuesPage.traces") }}</label>
      <Checkbox class="inline" v-model="filter.random" :aria-label="t('annotationQueuesPage.random_sample')">{{ " " + t("annotationQueuesPage.pick_them_at_random_from_all") }}</Checkbox>
      <Button variant="primary" type="submit" :disabled="adding">{{ t("annotationQueuesPage.add_traces") }}</Button>
    </form>
  </Modal>
</template>

<style scoped>
.muted { color: var(--mt-muted); }
.modal-form { display: flex; flex-direction: column; gap: 12px; }
.inline { display: flex; align-items: center; gap: 8px; font-size: var(--mt-fs-md); }
</style>
