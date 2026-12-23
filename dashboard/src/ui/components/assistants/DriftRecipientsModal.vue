<script setup lang="ts">
import { ref } from "vue";
import { describeApiError } from "@/application/describe-api-error";
import { parseRecipients } from "../../alert-format";
import { useAssistantApi } from "../../composables/useAssistantApi";
import Button from "../Button.vue";
import FormField from "../FormField.vue";
import Modal from "../Modal.vue";
import TextInput from "../TextInput.vue";
import { t } from "../../i18n";

/** A quién se escribe cuando el agente usa una conexión que nadie ha aprobado (ADR-053). */
const props = defineProps<{ experimentId: string; recipients: string[] }>();
const emit = defineEmits<{ close: []; saved: [recipients: string[]] }>();

const api = useAssistantApi();
const text = ref(props.recipients.join("\n"));
const saving = ref(false);
const error = ref<string | null>(null);

async function save() {
  saving.value = true;
  error.value = null;
  try {
    const saved = await api.setDriftRecipients(props.experimentId, parseRecipients(text.value));
    emit("saved", saved.recipients);
    emit("close");
  } catch (e) {
    error.value = describeApiError(e as Error);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal :title="t('driftRecipients.title')" @close="emit('close')">
    <form class="modal-form" data-testid="drift-form" @submit.prevent="save">
      <p class="hint">{{ t("driftRecipients.intro") }}</p>
      <FormField :label="t('budgetModal.email')" :error="error ?? undefined" :hint="t('budgetModal.one_address_per_line_up_to')">
        <TextInput v-model="text" multiline :rows="3" :aria-label="t('budgetModal.recipients')" />
      </FormField>
      <div class="actions"><Button variant="primary" type="submit" :loading="saving" data-testid="drift-save">{{ t("driftRecipients.save") }}</Button></div>
    </form>
  </Modal>
</template>

<style scoped src="./form.css"></style>
