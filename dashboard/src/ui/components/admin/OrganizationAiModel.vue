<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useQuasar } from "quasar";
import type { LlmSettingsDto } from "@/application/identity-api";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { notifyErrorWith } from "../../composables/useAdminDirectory";
import Button from "../Button.vue";
import TextInput from "../TextInput.vue";
import { t } from "../../i18n";

/** Modelo de IA de la organización para generar ejemplos de dataset (ADR-111). La clave nunca vuelve del servidor. */
const props = defineProps<{ organizationId: string }>();
const api = useIdentityApi();
const $q = useQuasar();

const saved = ref<LlmSettingsDto | null>(null);
const baseUrl = ref("");
const model = ref("");
const apiKey = ref("");
const saving = ref(false);

function adopt(settings: LlmSettingsDto) {
  saved.value = settings;
  baseUrl.value = settings.baseUrl ?? "";
  model.value = settings.model ?? "";
  apiKey.value = "";
}

// la clave solo se puede dejar en blanco si la URL no cambia
const needsKey = computed(() => !saved.value?.configured || baseUrl.value.trim() !== saved.value.baseUrl);
const ready = computed(() => !!baseUrl.value.trim() && !!model.value.trim() && (!needsKey.value || !!apiKey.value.trim()));

onMounted(async () => {
  try {
    adopt(await api.getLlmSettings(props.organizationId));
  } catch (error) {
    notifyErrorWith($q.notify, t("aiModel.could_not_load"), error);
  }
});

async function save() {
  saving.value = true;
  try {
    adopt(await api.saveLlmSettings(props.organizationId, { baseUrl: baseUrl.value.trim(), model: model.value.trim(), apiKey: apiKey.value.trim() || undefined }));
    $q.notify({ message: t("aiModel.saved"), color: "positive", timeout: 2000 });
  } catch (error) {
    notifyErrorWith($q.notify, t("aiModel.could_not_save"), error);
  } finally {
    saving.value = false;
  }
}

async function remove() {
  try {
    await api.deleteLlmSettings(props.organizationId);
    adopt({ configured: false, baseUrl: null, model: null, updatedAt: null });
  } catch (error) {
    notifyErrorWith($q.notify, t("aiModel.could_not_save"), error);
  }
}
</script>

<template>
  <div class="adm-card panel" data-testid="ai-model">
    <h3 class="adm-section-title">{{ t("aiModel.title") }}</h3>
    <p class="adm-hint">{{ t("aiModel.intro") }}</p>
    <form class="form" @submit.prevent="save">
      <label class="field"><span class="field-label">{{ t("aiModel.base_url") }}</span><TextInput v-model="baseUrl" placeholder="https://api.groq.com/openai/v1" /></label>
      <label class="field"><span class="field-label">{{ t("aiModel.model") }}</span><TextInput v-model="model" placeholder="llama-3.3-70b-versatile" /></label>
      <label class="field">
        <span class="field-label">{{ t("aiModel.api_key") }}</span>
        <TextInput v-model="apiKey" type="password" autocomplete="off" :placeholder="needsKey ? '' : t('aiModel.key_saved')" />
      </label>
      <div class="actions">
        <Button v-if="saved?.configured" variant="danger" @click="remove">{{ t("aiModel.remove") }}</Button>
        <Button variant="primary" type="submit" :disabled="!ready || saving">{{ t("aiModel.save") }}</Button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 520px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
