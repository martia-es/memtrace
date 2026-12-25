<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAsync } from "../composables/useAsync";
import { useAssistantAccess } from "../composables/useAssistantAccess";
import { useAssistantApi } from "../composables/useAssistantApi";
import type { AgentSummary } from "@/domain/agent-summary";
import AssistantAttention from "../components/assistants/AssistantAttention.vue";
import AssistantConnections from "../components/assistants/AssistantConnections.vue";
import AssistantEnvironments from "../components/assistants/AssistantEnvironments.vue";
import AssistantHero from "../components/assistants/AssistantHero.vue";
import AssistantSummary from "../components/assistants/AssistantSummary.vue";
import EditAssistantModal from "../components/assistants/EditAssistantModal.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import { t } from "../i18n";

/** Ficha de un asistente (ADR-053), una sola vista: cabecera con sus entornos, lo que necesita a alguien, cifras y conexiones. */
const props = defineProps<{ experimentId: string }>();
const REFRESH_MS = 30_000;

const route = useRoute();
const api = useAssistantApi();
const { canManage, canGovern, canDeploy, canManagePeople, organizationId } = useAssistantAccess(() => props.experimentId);

const card = useAsync((signal) => api.getAssistant(props.experimentId, signal));
void card.run();
const nowMs = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(() => {
    nowMs.value = Date.now();
    void card.run();
  }, REFRESH_MS);
});
onBeforeUnmount(() => clearInterval(timer));

// una sola vista (ADR-053): los enlaces antiguos con `?tab=connections` bajan a esa sección
const connectionsEl = ref<HTMLElement | null>(null);
watch(
  () => [route.query.tab === "connections", card.data.value !== null] as const,
  async ([wanted, loaded]) => {
    if (!wanted || !loaded) return;
    await nextTick();
    connectionsEl.value?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  },
  { immediate: true },
);
const connections = ref<InstanceType<typeof AssistantConnections> | null>(null);
function reviewConnections() {
  connections.value?.showPending();
  connectionsEl.value?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}
// lo carga AssistantSummary; la tarjeta de avisos usa sus alertas y su frase de salud
const summary = ref<AgentSummary | null>(null);
const summaryView = ref<InstanceType<typeof AssistantSummary> | null>(null);
const editing = ref(false);
</script>

<template>
  <div class="page">
    <PageHeader
      :crumbs="[{ label: 'Assistants', to: { name: 'assistants' } }, { label: card.data.value?.name ?? '…' }]"
      icon="M12 8V4M8 4h8M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM9 14h.01M15 14h.01"
      :title="card.data.value?.name ?? t('assistantDetailPage.assistant')"
    />

    <ErrorBanner v-if="card.error.value" :error="card.error.value" @retry="card.run()" />
    <LoadingState v-else-if="!card.data.value" size="lg" />

    <template v-else>
      <div class="lead">
        <AssistantHero :card="card.data.value" :can-manage="canManage" :can-manage-people="canManagePeople" :organization-id="organizationId" @edit="editing = true">
          <AssistantEnvironments :card="card.data.value" :can-manage="canManage" :can-govern="canGovern" :can-deploy="canDeploy" :now-ms="nowMs" data-testid="section-environments" @changed="card.run()" />
        </AssistantHero>
        <AssistantAttention :card="card.data.value" :summary="summary" :experiment-id="experimentId" @review="reviewConnections" @causes="summaryView?.openActivity()" />
      </div>

      <AssistantSummary ref="summaryView" :card="card.data.value" :experiment-id="experimentId" @loaded="summary = $event">
        <div ref="connectionsEl" class="connections" data-testid="section-connections">
          <AssistantConnections ref="connections" :card="card.data.value" :can-manage="canManage" :can-govern="canGovern" :now-ms="nowMs" :organization-id="organizationId" @changed="card.run()" />
        </div>
      </AssistantSummary>
    </template>

    <EditAssistantModal v-if="editing && card.data.value" :card="card.data.value" :can-govern="canGovern" @close="editing = false" @saved="card.run()" />
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 20px; padding: 20px 24px 24px; background: var(--mt-bg); }
.lead { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 16px; }
.connections { min-width: 0; scroll-margin-top: 12px; }
@media (max-width: 899px) {
  .page { padding: 16px; }
  .lead { grid-template-columns: minmax(0, 1fr); }
}
</style>
