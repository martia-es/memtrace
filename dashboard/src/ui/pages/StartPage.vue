<script setup lang="ts">
import { useSettingsModal } from "../composables/useSettingsModal";
import EmptyState from "../components/EmptyState.vue";
import Button from "../components/Button.vue";
import { t } from "../i18n";

/** Aterrizaje de quien no puede leer ningún experimento (p. ej. un org_admin sin rol de trabajo): Settings se abre encima. */
const { target, open } = useSettingsModal();
</script>

<template>
  <q-page>
    <EmptyState variant="page" icon="apartment" :title="t('startPage.title')" data-testid="start-page">
      {{ t("startPage.body") }}
      <template v-if="!target">
        <br />
        <Button variant="primary" data-testid="start-open-settings" @click="open({ scope: 'members' })">{{ t("startPage.open_settings") }}</Button>
      </template>
    </EmptyState>
  </q-page>
</template>
