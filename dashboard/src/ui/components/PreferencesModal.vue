<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import { allowedModes, MODE_LABELS, resolveMode, type AssistantDisplayMode } from "@/domain/assistant-display";
import { preferredMode, setUserMode } from "../composables/useAssistantDisplay";
import { useIdentityApi } from "../composables/useIdentityApi";
import { t } from "../i18n";
import Button from "./Button.vue";
import ErrorBanner from "./ErrorBanner.vue";
import Modal from "./Modal.vue";
import SegmentedControl from "./SegmentedControl.vue";

/** Preferencias propias (R6): se guardan en la cuenta. */
const emit = defineEmits<{ close: [] }>();

const identityApi = useIdentityApi();
const experiment = inject(CURRENT_EXPERIMENT, computed(() => null));
const theme = computed(() => experiment.value?.organizationTheme ?? null);
const options = computed(() => allowedModes(theme.value).map((m) => ({ value: m, label: MODE_LABELS[m], testid: `pref-${m}` })));
const selected = computed(() => resolveMode(theme.value, preferredMode.value));
const failure = ref<Error | null>(null);
let last: AssistantDisplayMode | null = null;

async function save(mode: AssistantDisplayMode | null) {
  const previous = preferredMode.value;
  last = mode;
  failure.value = null;
  setUserMode(mode);
  try {
    await identityApi.setAssistantMode(mode);
  } catch (error) {
    setUserMode(previous);
    failure.value = error as Error;
  }
}
</script>

<template>
  <Modal :title="t('preferences.title')" @close="emit('close')">
    <div class="preferences" data-testid="preferences">
      <b>{{ t("preferences.assistantView") }}</b>
      <SegmentedControl :options="options" :model-value="selected" :aria-label="t('preferences.assistantView')" @update:model-value="save($event as AssistantDisplayMode)" />
      <p>{{ t("preferences.hint") }}</p>
      <ErrorBanner v-if="failure" :error="failure" @retry="save(last)" />
    </div>
    <template #footer>
      <Button :disabled="preferredMode === null" data-testid="pref-default" @click="save(null)">{{ t("preferences.useOrganization") }}</Button>
      <Button variant="primary" @click="emit('close')">{{ t("preferences.done") }}</Button>
    </template>
  </Modal>
</template>

<style scoped>
.preferences { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.preferences p { margin: 0; font-size: var(--mt-fs-md); color: var(--mt-muted); }
</style>
