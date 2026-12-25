<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { AssistantCardDto, DeploymentSummaryDto, EnvironmentDto } from "@contract";
import { useAsync } from "../../composables/useAsync";
import { useAssistantApi } from "../../composables/useAssistantApi";
import { canDeploy as canDeployTo } from "@/domain/assistants";
import { canTalkTo } from "@/domain/chat-dock";
import { useChatDock } from "../../composables/useChatDock";
import EmptyState from "../EmptyState.vue";
import SideDrawer from "../SideDrawer.vue";
import AccessPanel from "./AccessPanel.vue";
import DeploymentDetails from "./DeploymentDetails.vue";
import DeploymentModal from "./DeploymentModal.vue";
import DeploymentRow from "./DeploymentRow.vue";
import DeployModal from "./DeployModal.vue";
import Button from "../Button.vue";
import { t } from "../../i18n";

/** Entornos de la ficha, una fila cada uno dentro de la cabecera; sus datos y quién puede llamarlo se abren en un panel lateral (ADR-053). */
const props = defineProps<{ card: AssistantCardDto; canManage: boolean; canGovern: boolean; canDeploy?: boolean; nowMs: number }>();
const emit = defineEmits<{ changed: [] }>();

const api = useAssistantApi();
const environments = useAsync((signal) => api.listEnvironments(props.card.experimentId, signal));
onMounted(() => void environments.run());

const openId = ref<string | null>(null);
const opened = computed<DeploymentSummaryDto | null>(() => props.card.deployments.find((d) => d.id === openId.value) ?? null);
const free = computed<EnvironmentDto[]>(() => (environments.data.value ?? []).filter((e) => !props.card.deployments.some((d) => d.environment.key === e.key)));
const modal = ref<{ deployment?: DeploymentSummaryDto } | null>(null);
const deploying = ref<DeploymentSummaryDto | null>(null);
const chatDock = useChatDock();
const talk = (d: DeploymentSummaryDto) =>
  chatDock.open({ experimentId: props.card.experimentId, deploymentId: d.id, agentName: props.card.name, environmentLabel: d.environment.label });
</script>

<template>
  <div class="envs">
    <EmptyState v-if="card.deployments.length === 0" class="guide" icon="cloud_off" :title="t('assistantEnvironments.no_deployments_yet')">
      {{ t("assistantEnvironments.add_the_api_of_this_assistant") }}
      <section class="setup" data-testid="setup-guide">
        <h3>{{ t("assistantEnvironments.set_up") }}</h3>
        <ol>
          <li><strong>{{ t("assistantEnvironments.add_a_deployment") }}</strong>{{ " " + t("assistantEnvironments.pick_an_environment_dev_pre_pro") }}</li>
          <li><strong>{{ t("assistantEnvironments.expose_a_health_endpoint") }}</strong>{{ " " + t("assistantEnvironments.memtrace_calls") + " " }}<code>/health</code>{{ " " + t("assistantEnvironments.on_that_url_or_the_one") }}</li>
          <li><strong>{{ t("assistantEnvironments.optional") }}</strong>{{ " " + t("assistantEnvironments.use") + " " }}<em>{{ t("assistantEnvironments.edit_details") }}</em>{{ " " + t("assistantEnvironments.to_link_the_repository_so_you") }}</li>
        </ol>
        <Button variant="primary" v-if="canManage && free.length > 0" class="primary" data-testid="setup-add" @click="modal = {}">{{ t("assistantEnvironments.add_your_first_deployment") }}</Button>
        <p v-else-if="!canManage" class="muted">{{ t("assistantEnvironments.ask_someone_with_permission_to_manage") }}</p>
      </section>
    </EmptyState>
    <template v-else>
      <ul class="rows">
        <DeploymentRow
          v-for="d in card.deployments"
          :key="d.id"
          :experiment-id="card.experimentId"
          :deployment="d"
          :can-manage="canManage"
          :now-ms="nowMs"
          :talkable="canTalkTo(card, d)"
          :deployable="props.canDeploy === true && canDeployTo(card, d)"
          @deploy="deploying = d"
          @talk="talk(d)"
          @open="openId = d.id"
          @edit="modal = { deployment: d }"
          @checked="emit('changed')"
        />
      </ul>
      <Button v-if="canManage && free.length > 0" variant="link" class="add" data-testid="add-deployment" @click="modal = {}"><q-icon name="add" size="16px" />{{ t("assistantEnvironments.add_deployment") }}</Button>
    </template>
    <SideDrawer v-if="opened" :title="`${card.name} · ${opened.environment.label}`" @close="openId = null">
      <div class="panel">
        <AccessPanel :experiment-id="card.experimentId" :deployment="opened" :can-govern="canGovern" :now-ms="nowMs" @changed="emit('changed')" />
        <DeploymentDetails :experiment-id="card.experimentId" :deployment="opened" :now-ms="nowMs" :chat-path="card.chat?.path ?? null" :repo="card.repo" />
      </div>
    </SideDrawer>
    <DeployModal v-if="deploying" :experiment-id="card.experimentId" :deployment="deploying" :repo="card.repo" :can-bypass="canGovern" @close="deploying = null" />
    <DeploymentModal v-if="modal" :experiment-id="card.experimentId" :deployment="modal.deployment" :environments="free" @close="modal = null" @saved="emit('changed')" />
  </div>
</template>

<style scoped>
.envs { display: flex; flex-direction: column; gap: 14px; }
/* el texto del estado vacío, legible sobre el fondo de la cabecera */
.guide :deep(.martia-empty__title), .guide :deep(.martia-empty__body) { color: var(--mt-hero-ink); }
.guide .setup { color: var(--mt-ink); }
/* columnas compartidas por todas las filas, para que las barras de los entornos se comparen de un vistazo */
.rows { display: grid; grid-template-columns: auto minmax(120px, 1fr) auto auto; gap: 16px; margin: 0; padding: 0; list-style: none; }
.envs .add { align-self: flex-start; color: var(--mt-hero-ink); }
.panel { display: flex; flex-direction: column; gap: 14px; }
.muted { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.setup { max-width: 520px; margin: 18px auto 0; padding: 14px 18px; text-align: left; background: var(--mt-card); border: 1px solid var(--mt-line); border-radius: var(--mt-radius); color: var(--mt-ink); }
.setup h3 { margin: 0 0 8px; font-size: var(--mt-fs-md); }
.setup ol { margin: 0 0 12px; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: var(--mt-fs-md); line-height: 1.45; }
.setup code { font-family: var(--mt-mono); font-size: var(--mt-fs-sm); }
@media (max-width: 899px) {
  .rows { grid-template-columns: minmax(0, 1fr) auto; }
}
</style>
