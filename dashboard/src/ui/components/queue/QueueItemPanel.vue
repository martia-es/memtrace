<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import { useQuasar } from "quasar";
import type { QueueResultCriterionDto, QueueResultItemDto, ScoreConfigDto } from "@contract";
import { shortId } from "@/domain/format";
import { finalValue } from "@/domain/queue-promotion";
import { columnOf } from "@/domain/queue-board";
import { useTraceApi } from "../../composables/useTraceApi";
import { usePermissions } from "../../composables/usePermissions";
import { valueChoices, valueLabel } from "../../score-config-form";
import PersonAvatar from "../assistants/PersonAvatar.vue";
import Button from "../Button.vue";
import Pill from "../Pill.vue";
import SideDrawer from "../SideDrawer.vue";
import TextInput from "../TextInput.vue";
import ToggleChip from "../ToggleChip.vue";
import TraceThreadPreview from "../TraceThreadPreview.vue";
import { t } from "../../i18n";

/**
 * Una conversación de la cola (ADR-050): qué se evaluó, qué respondió cada revisor y la decisión del técnico,
 * que es una capa aparte y nunca cambia las respuestas.
 */
const props = defineProps<{ queueId: string; row: QueueResultItemDto; configs: ScoreConfigDto[]; images: Map<string, string | null> }>();
const emit = defineEmits<{ close: []; saved: [] }>();

const api = useTraceApi();
const route = useRoute();
const $q = useQuasar();
const experimentId = computed(() => route.params.experimentId as string);
const column = computed(() => columnOf(props.row));
const gone = ref(props.row.expired);
const canDecide = computed(() => column.value !== "to_review" && column.value !== "unreviewable");
const criteria = computed(() => props.row.criteria.flatMap((c) => {
  const config = props.configs.find((x) => x.id === c.configId);
  return config ? [{ ...c, config }] : [];
}));

// el valor acordado viene ya puesto: así se puede escribir solo la respuesta correcta
const initial = (c: QueueResultCriterionDto) => c.resolution?.value ?? finalValue(props.row, c.configId, props.configs.find((x) => x.id === c.configId)) ?? "";
const values = reactive<Record<string, string>>(Object.fromEntries(props.row.criteria.map((c) => [c.configId, initial(c)])));
// una sola respuesta correcta por conversación: se guarda en el criterio que ya la tiene o en el primero que se decide
const typed = props.row.criteria.find((c) => c.resolution?.expectedOutput);
const expected = ref(typed?.resolution?.expectedOutput ?? "");
const host = computed(() => typed ?? props.row.criteria.find((c) => c.status === "disagreement") ?? props.row.criteria.find((c) => values[c.configId]));

const changes = computed(() =>
  props.row.criteria.flatMap((c) => {
    const value = String(values[c.configId] ?? "");
    const expectedOutput = (c.configId === host.value?.configId ? expected.value.trim() : c.resolution?.expectedOutput) || null;
    const same = value === initial(c) && expectedOutput === (c.resolution?.expectedOutput ?? null);
    return value && !same ? [{ configId: c.configId, body: { value, expectedOutput } }] : [];
  }),
);
const settles = computed(() => column.value === "decide" && props.row.criteria.every((c) => c.status !== "disagreement" || !!values[c.configId]));
const busy = ref(false);

const { can } = usePermissions();
const confirming = ref(false);
async function remove() {
  busy.value = true;
  try {
    await api.removeQueueItem(props.queueId, props.row.id);
    emit("saved");
    emit("close");
  } catch (error) {
    notifyError(t("queueBoard.could_not_remove"), error);
  } finally {
    busy.value = false;
  }
}

function notifyError(action: string, error: unknown) {
  $q.notify({ message: `${action}: ${error instanceof Error ? error.message : String(error)}`, color: "negative", timeout: 5000 });
}

async function save() {
  busy.value = true;
  try {
    for (const c of changes.value) await api.resolveQueueItem(props.queueId, props.row.id, c.configId, c.body);
    emit("saved");
    emit("close");
  } catch (error) {
    notifyError(t("queueResults.could_not_save_the_resolution"), error);
    emit("saved");
  } finally {
    busy.value = false;
  }
}

async function clear(configId: string) {
  busy.value = true;
  try {
    await api.clearQueueResolution(props.queueId, props.row.id, configId);
    emit("saved");
    emit("close");
  } catch (error) {
    notifyError(t("queueResults.could_not_clear_the_resolution"), error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <SideDrawer :title="t('queueBoard.item')" :initial-width="640" @close="emit('close')">
    <div class="panel" data-testid="queue-item-panel">
      <div class="top">
        <Pill :tone="column === 'decide' ? 'error' : column === 'ready' ? 'ok' : 'neutral'">{{ t(`queueBoard.${column}`) }}</Pill>
        <router-link v-for="p in row.promotedTo" :key="p.datasetId" :to="{ name: 'dataset', params: { datasetId: p.datasetId } }">{{ p.datasetName }} v{{ p.version }}</router-link>
        <router-link v-if="row.traceId && !gone" class="push" :to="{ name: 'trace', params: { experimentId, traceId: row.traceId } }">{{ t("queueBoard.open_trace") }}</router-link>
        <router-link v-else-if="!row.traceId" class="push" :to="{ name: 'runs', params: { experimentId } }">{{ t("queueResults.run_id_item_index", { id: shortId(row.datasetRunId ?? ""), index: row.itemIndex }) }}</router-link>
      </div>

      <TraceThreadPreview v-if="row.traceId" :trace-id="row.traceId" :item="{ queueId, id: row.id }" class="thread" @gone="gone = true" />

      <p v-if="column === 'unreviewable'" class="muted">{{ t("queueResults.marked_unreviewable_by_a_reviewer_not") }}</p>
      <p v-else-if="column === 'to_review'" class="muted">{{ t("queueBoard.pending_note") }}</p>

      <section v-for="c in criteria" :key="c.configId" class="crit" data-testid="criterion">
        <h3>{{ c.config.name }}</h3>
        <p v-if="c.config.description" class="muted">{{ c.config.description }}</p>
        <ul>
          <li v-for="l in c.labels" :key="l.userId">
            <PersonAvatar :name="l.name ?? t('queueResults.former_member')" email="" :image="images.get(l.userId) ?? null" />
            <span>{{ l.name ?? t("queueResults.former_member") }}: <strong>{{ valueLabel(c.config, l.value) }}</strong><span v-if="l.comment" class="muted"> “{{ l.comment }}”</span></span>
            <Pill v-if="!l.isReviewer">{{ t("queueResults.no_longer_a_reviewer") }}</Pill>
          </li>
          <li v-if="!c.labels.length" class="muted">{{ t("queueResults.nobody_labelled_this_criterion") }}</li>
        </ul>
        <div v-if="canDecide" class="choices">
          <span class="muted">{{ t("queueResults.final_value") }}</span>
          <template v-if="valueChoices(c.config)">
            <ToggleChip v-for="o in valueChoices(c.config)!" :key="o.value" :pressed="values[c.configId] === o.value" data-testid="choice" @click="values[c.configId] = o.value">{{ o.label }}</ToggleChip>
          </template>
          <TextInput v-else v-model="values[c.configId]" type="number" :aria-label="t('queueResults.final_value')" />
          <Button v-if="c.resolution" size="sm" :disabled="busy" data-testid="clear-resolution" @click="clear(c.configId)">{{ t("queueResults.clear_decision") }}</Button>
        </div>
      </section>

      <template v-if="canDecide && criteria.length">
        <label class="expected">
          <strong>{{ t("queueBoard.what_should_agent_say") }}</strong>
          <TextInput multiline v-model="expected" :rows="3" :aria-label="t('queueResults.correct_answer')" />
        </label>
        <Button variant="primary" :disabled="!changes.length" :loading="busy" data-testid="save-resolution" @click="save">{{ settles ? t("queueBoard.save_to_ready") : t("queueResults.save_decision") }}</Button>
        <p class="muted">{{ t("queueResults.each_reviewer_s_answer_and_your") }}</p>
      </template>

      <div v-if="can('queue:manage')" class="choices">
        <Button v-if="!confirming" variant="link" size="sm" data-testid="remove-item" @click="confirming = true">{{ t("queueBoard.remove_from_queue") }}</Button>
        <template v-else>
          <span class="muted">{{ t("queueBoard.remove_warning") }}</span>
          <Button size="sm" :disabled="busy" data-testid="remove-confirm" @click="remove">{{ t("queueBoard.remove_from_queue") }}</Button>
          <Button variant="link" size="sm" @click="confirming = false">{{ t("queueBoard.keep") }}</Button>
        </template>
      </div>
    </div>
  </SideDrawer>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: 16px; font-size: var(--mt-fs-md); }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.push { margin-left: auto; }
.thread { max-height: 45vh; margin: 0; }
.muted { margin: 0; color: var(--mt-muted); }
.crit { display: flex; flex-direction: column; gap: 8px; }
.crit h3 { margin: 0; font-size: var(--mt-fs-read); font-weight: 800; }
ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
li { display: flex; align-items: center; gap: 8px; }
.choices { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.expected { display: flex; flex-direction: column; gap: 6px; }
</style>
