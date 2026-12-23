<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useQuasar } from "quasar";
import type { AccessTokenDto } from "@/application/identity-api";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { formatDate, notifyErrorWith } from "../../composables/useAdminDirectory";
import Button from "../Button.vue";
import FormField from "../FormField.vue";
import Select from "../Select.vue";
import TextInput from "../TextInput.vue";
import { t } from "../../i18n";
import EmptyState from "../EmptyState.vue";

/**
 * Tokens de acceso personales (ADR-110): permiten al Claude Code de cada persona leer MemTrace por MCP con sus permisos.
 * El valor completo solo se muestra una vez, dentro del comando que lo conecta.
 */
const api = useIdentityApi();
const $q = useQuasar();

const tokens = ref<AccessTokenDto[]>([]);
const loading = ref(true);
const creating = ref(false);
const name = ref("");
const days = ref<number>(90);
const revealed = ref<string | null>(null);

const dayOptions = computed(() => [30, 90, 180, 365].map((value) => ({ value, label: t("accessTokens.days", { count: value }) })));

async function load() {
  loading.value = true;
  try {
    tokens.value = await api.listAccessTokens();
  } catch (error) {
    notifyErrorWith($q.notify, t("accessTokens.could_not_load"), error);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

async function create() {
  creating.value = true;
  try {
    const created = await api.createAccessToken(name.value.trim(), days.value);
    revealed.value = created.plaintext;
    name.value = "";
    tokens.value = await api.listAccessTokens();
  } catch (error) {
    notifyErrorWith($q.notify, t("accessTokens.could_not_create"), error);
  } finally {
    creating.value = false;
  }
}

async function revoke(tokenId: string) {
  try {
    await api.revokeAccessToken(tokenId);
    tokens.value = await api.listAccessTokens();
  } catch (error) {
    notifyErrorWith($q.notify, t("accessTokens.could_not_revoke"), error);
  }
}

function command(token: string): string {
  return `claude mcp add --transport http memtrace ${window.location.origin}/api/mcp --header "Authorization: Bearer ${token}"`;
}

function copy(text: string) {
  void navigator.clipboard.writeText(text);
  $q.notify({ message: t("accessTokens.copied"), timeout: 1200, position: "bottom" });
}
</script>

<template>
  <div class="access-tokens">
    <p class="adm-hint">{{ t("accessTokens.intro") }}</p>
    <p class="adm-hint">{{ t("accessTokens.privacy") }}</p>

    <div v-if="revealed" class="adm-card revealed" data-testid="token-revealed">
      <p class="revealed-title">{{ t("accessTokens.new_token_created") }}</p>
      <div class="adm-snippet">
        <pre>{{ command(revealed) }}</pre>
        <Button @click="copy(command(revealed))">{{ t("accessTokens.copy") }}</Button>
      </div>
      <Button size="sm" class="dismiss" @click="revealed = null">{{ t("accessTokens.done") }}</Button>
    </div>

    <form class="create-row" @submit.prevent="create">
      <FormField :label="t('accessTokens.name_label')" class="grow">
        <TextInput v-model="name" :placeholder="t('accessTokens.name_placeholder')" data-testid="token-name" />
      </FormField>
      <FormField :label="t('accessTokens.expires_label')" as="div">
        <Select v-model="days" :options="dayOptions" />
      </FormField>
      <Button variant="primary" type="submit" :disabled="creating || !name.trim()" data-testid="token-create">{{ t("accessTokens.create") }}</Button>
    </form>

    <h4 class="adm-section-title">{{ t("accessTokens.active_count", { count: tokens.length }) }}</h4>
    <ul v-if="tokens.length" class="adm-list">
      <li v-for="token in tokens" :key="token.id" class="adm-item" :data-testid="`token-${token.id}`">
        <div class="adm-item-main">
          <span class="adm-item-title">{{ token.name }} <span class="mono">{{ token.tokenPrefix }}…</span></span>
          <span class="adm-item-meta">{{ t("accessTokens.created_used", { created: formatDate(token.createdAt), expires: formatDate(token.expiresAt), used: formatDate(token.lastUsedAt) }) }}</span>
        </div>
        <Button variant="danger" @click="revoke(token.id)">{{ t("accessTokens.revoke") }}</Button>
      </li>
    </ul>
    <EmptyState v-else-if="!loading" variant="compact" icon="key">{{ t("accessTokens.empty") }}</EmptyState>
  </div>
</template>

<style scoped>
.access-tokens {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.revealed {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border: 1px solid var(--mt-accent);
}
.revealed-title {
  margin: 0;
  font-size: var(--mt-fs-md);
  font-weight: 700;
}
.dismiss {
  align-self: flex-start;
}
.create-row {
  display: flex;
  align-items: flex-end;
  gap: 12px;
}
.grow {
  flex: 1;
}
.mono {
  font-family: var(--mt-mono);
}
.adm-section-title {
  margin: 0;
}
</style>
