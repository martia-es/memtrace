<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useQuasar } from "quasar";
import type { GenerationInfoDto } from "@/application/trace-api";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Checkbox from "./Checkbox.vue";
import ErrorBanner from "./ErrorBanner.vue";
import Modal from "./Modal.vue";
import TextInput from "./TextInput.vue";
import { t, tp } from "../i18n";

/** Ejemplos similares a los items elegidos (ADR-111): se piden, se revisan y solo lo marcado se guarda. */
const props = defineProps<{ datasetId: string; itemIds: string[]; nextVersion: string }>();
const emit = defineEmits<{ close: []; added: [] }>();

interface Draft {
  input: string;
  expected: string;
  keep: boolean;
  /** el valor original era JSON (p. ej. mensajes): se guarda como JSON */
  inputJson: boolean;
  expectedJson: boolean;
}

const api = useTraceApi();
const $q = useQuasar();
const info = ref<GenerationInfoDto | null>(null);
const count = ref("10");
const instruction = ref("");
const drafts = ref<Draft[]>([]);
const seedItemIds = ref<string[]>([]);
const generating = ref(false);
const saving = ref(false);
const error = ref<Error | null>(null);

const kept = computed(() => drafts.value.filter((d) => d.keep && d.input.trim()));
const validCount = computed(() => Number.isInteger(Number(count.value)) && Number(count.value) >= 1 && Number(count.value) <= 50);
const asError = (e: unknown) => (e instanceof Error ? e : new Error(t("datasetItemsEditor.unknown_error")));
const asText = (value: unknown) => (value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value, null, 2));

function parse(text: string, json: boolean): unknown {
  if (!json) return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

onMounted(async () => {
  try {
    info.value = await api.getGenerationInfo(props.datasetId);
  } catch (e) {
    error.value = asError(e);
  }
});

async function generate() {
  generating.value = true;
  error.value = null;
  try {
    const result = await api.generateDatasetItems(props.datasetId, { itemIds: props.itemIds, count: Number(count.value), instruction: instruction.value.trim() || undefined });
    seedItemIds.value = result.seedItemIds;
    drafts.value = result.drafts.map((d) => ({
      input: asText(d.input),
      expected: asText(d.expectedOutput),
      keep: true,
      inputJson: typeof d.input !== "string",
      expectedJson: d.expectedOutput !== null && typeof d.expectedOutput !== "string",
    }));
  } catch (e) {
    error.value = asError(e);
  } finally {
    generating.value = false;
  }
}

async function save() {
  saving.value = true;
  error.value = null;
  try {
    await api.acceptGeneratedItems(props.datasetId, {
      items: kept.value.map((d) => ({ input: parse(d.input, d.inputJson), expectedOutput: d.expected.trim() ? parse(d.expected, d.expectedJson) : null })),
      seedItemIds: seedItemIds.value,
    });
    $q.notify({ message: tp("generateItems.added", kept.value.length), color: "positive", timeout: 2500 });
    emit("added");
  } catch (e) {
    error.value = asError(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal :title="tp('generateItems.title', itemIds.length)" wide @close="emit('close')">
    <div class="modal-form" data-testid="generate-items">
      <p v-if="info && !info.configured" class="muted">{{ t("generateItems.not_configured") }}</p>
      <template v-else-if="info">
        <div class="request">
          <label class="field count"><span class="field-label">{{ t("generateItems.how_many") }}</span><TextInput v-model="count" type="number" data-testid="generate-count" /></label>
          <label class="field grow"><span class="field-label">{{ t("generateItems.instruction") }}</span><TextInput v-model="instruction" :placeholder="t('generateItems.instruction_placeholder')" /></label>
          <Button :variant="drafts.length ? 'secondary' : 'primary'" :disabled="generating || !validCount" data-testid="generate-run" @click="generate">
            {{ generating ? t("generateItems.generating") : drafts.length ? t("generateItems.regenerate") : t("generateItems.generate") }}
          </Button>
        </div>
        <p class="muted">{{ t("generateItems.sent_to", { provider: info.provider ?? "", model: info.model ?? "" }) }}</p>
      </template>
      <ErrorBanner v-if="error" :error="error" />
      <div v-for="(draft, i) in drafts" :key="i" class="draft" data-testid="draft">
        <Checkbox :checked="draft.keep" :aria-label="t('generateItems.keep_n', { n: i + 1 })" @change="draft.keep = !draft.keep" />
        <TextInput v-model="draft.input" multiline :rows="2" :aria-label="t('datasetItemsEditor.input')" />
        <TextInput v-model="draft.expected" multiline :rows="2" :aria-label="t('datasetItemsEditor.expected_output')" />
      </div>
    </div>
    <template #footer>
      <Button @click="emit('close')">{{ t("generateItems.cancel") }}</Button>
      <Button variant="primary" :disabled="kept.length === 0 || saving || generating" data-testid="generate-save" @click="save">
        {{ t("generateItems.add", { count: kept.length, version: nextVersion }) }}
      </Button>
    </template>
  </Modal>
</template>

<style scoped>
.request {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.count {
  width: 110px;
}
.grow {
  flex: 1;
  min-width: 220px;
}
.muted {
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
}
.draft {
  display: grid;
  grid-template-columns: auto 1fr 1fr;
  gap: 10px;
  align-items: start;
}
</style>
