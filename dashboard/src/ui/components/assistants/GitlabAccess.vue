<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { CiCredentialDto } from "@contract";
import { describeApiError } from "@/application/describe-api-error";
import { formatDateTime } from "@/domain/format";
import { t } from "../../i18n";
import { useAssistantApi } from "../../composables/useAssistantApi";
import Button from "../Button.vue";
import CodeBlock from "../CodeBlock.vue";
import FormField from "../FormField.vue";
import TextInput from "../TextInput.vue";

/** Token de GitLab del agente (ADR-064). Solo se escribe, sustituye o borra: nunca se muestra. */
const props = defineProps<{ experimentId: string; canGovern: boolean }>();

const api = useAssistantApi();
const credential = ref<CiCredentialDto | null>(null);
const token = ref("");
const secret = ref("");
const error = ref("");
const busy = ref(false);

async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = "";
  try {
    await action();
  } catch (e) {
    error.value = (e as { fields?: Record<string, string> }).fields?.token ?? describeApiError(e as Error);
  } finally {
    busy.value = false;
  }
}

const load = () => run(async () => void (credential.value = await api.getCiCredential(props.experimentId)));
const save = () =>
  run(async () => {
    const saved = await api.saveCiCredential(props.experimentId, token.value.trim());
    credential.value = saved;
    secret.value = saved.webhookSecret;
    token.value = "";
  });
const remove = () =>
  run(async () => {
    await api.deleteCiCredential(props.experimentId);
    secret.value = "";
    credential.value = await api.getCiCredential(props.experimentId);
  });

onMounted(load);
</script>

<template>
  <FormField :label="t('gitlabAccess.access_token')">
    <p v-if="credential?.configured" class="hint" data-testid="token-status">
      {{ credential.matchesRepo ? t("gitlabAccess.saved_on_date", { date: formatDateTime(credential.updatedAt!) }) : t("gitlabAccess.repository_changed") }}
    </p>
    <template v-if="canGovern">
      <TextInput v-model="token" type="password" :placeholder="credential?.configured ? t('gitlabAccess.paste_to_replace') : 'glpat-…'" data-testid="gitlab-token" @enter="save" />
      <div class="row">
        <Button :disabled="busy || token.trim() === ''" data-testid="save-token" @click="save">{{ t("gitlabAccess.save_token") }}</Button>
        <Button v-if="credential?.configured" variant="link" :disabled="busy" data-testid="delete-token" @click="remove">{{ t("gitlabAccess.delete_token") }}</Button>
      </div>
    </template>
    <p class="hint">{{ canGovern ? t("gitlabAccess.token_advice") : t("gitlabAccess.needs_governance") }}</p>
    <span v-if="error" class="field-error">{{ error }}</span>
  </FormField>
  <FormField v-if="credential?.configured" :label="t('gitlabAccess.webhook')">
    <CodeBlock lang="shell" :code="`https://<memtrace-api>${credential.webhookPath}`" />
    <template v-if="secret">
      <CodeBlock lang="shell" :code="secret" data-testid="webhook-secret" />
      <p class="hint">{{ t("gitlabAccess.secret_shown_once") }}</p>
    </template>
    <p class="hint">{{ t("gitlabAccess.webhook_help") }}</p>
  </FormField>
</template>

<style scoped src="./form.css"></style>
