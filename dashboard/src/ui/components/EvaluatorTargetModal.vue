<script setup lang="ts">
import { computed, ref } from "vue";
import { useQuasar } from "quasar";
import { useIdentityApi } from "../composables/useIdentityApi";
import { formatTargetPercent, parseTargetPercent } from "../score-config-form";
import Modal from "./Modal.vue";
import TextInput from "./TextInput.vue";
import Button from "./Button.vue";
import { t } from "../i18n";

/**
 * Objetivo de pass rate de un evaluador (ADR-108), editable desde su tarjeta en Quality trends.
 * Vacío o «Use default» = sin objetivo propio, el evaluador vuelve al 80 %.
 */
const props = defineProps<{ experimentId: string; evaluatorName: string; /** objetivo propio actual (0-1); null si usa el valor por defecto */ current: number | null }>();
const emit = defineEmits<{ close: []; saved: [] }>();

const api = useIdentityApi();
const $q = useQuasar();

/** El input numérico emite number al teclear; se trata siempre como texto antes de convertirlo. */
const percent = ref<string | number>(formatTargetPercent(props.current));
const saving = ref(false);
const parsed = computed(() => parseTargetPercent(String(percent.value)));
const invalid = computed(() => Number.isNaN(parsed.value));

async function run(action: () => Promise<unknown>) {
  saving.value = true;
  try {
    await action();
    emit("saved");
    emit("close");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    $q.notify({ message: t("evaluatorTargetModal.could_not_save_the_target_detail", { detail }), color: "negative", timeout: 4000 });
  } finally {
    saving.value = false;
  }
}

/** Un valor vacío equivale a quitar el objetivo propio. */
function save() {
  const value = parsed.value;
  if (value === null) return run(() => api.removeEvaluatorTarget(props.experimentId, props.evaluatorName));
  return run(() => api.setEvaluatorTarget(props.experimentId, props.evaluatorName, value));
}
</script>

<template>
  <Modal :title="t('evaluatorTargetModal.target_for_name', { name: evaluatorName })" @close="emit('close')">
    <form class="modal-form" @submit.prevent="save">
      <TextInput v-model="percent" type="number" step="any" min="1" max="100" autofocus :placeholder="t('evaluatorTargetModal.target_pass_rate_in_empty_default')" :aria-label="t('evaluatorTargetModal.target_pass_rate')" />
      <p class="hint">{{ t("evaluatorTargetModal.hint") }}</p>
      <div class="actions">
        <Button variant="primary" type="submit" :disabled="saving || invalid">{{ t("evaluatorTargetModal.save") }}</Button>
        <Button v-if="current !== null" variant="link" :disabled="saving" @click="percent = ''; save()">{{ t("evaluatorTargetModal.use_default") }}</Button>
      </div>
    </form>
  </Modal>
</template>

<style scoped>
.hint { color: var(--mt-muted); font-size: var(--mt-fs-md); margin: 0; }
.modal-form { display: flex; flex-direction: column; gap: 12px; }
.actions { display: flex; align-items: center; gap: 12px; }
</style>
