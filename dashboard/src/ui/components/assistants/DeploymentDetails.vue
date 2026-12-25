<script setup lang="ts">
import { computed } from "vue";
import type { DeploymentSummaryDto, RepoConfigDto } from "@contract";
import { useAsync } from "../../composables/useAsync";
import { useAssistantApi } from "../../composables/useAssistantApi";
import { chatUrl } from "@/domain/chat-dock";
import { formatDuration } from "@/domain/format";
import { formatRelativeTime } from "../../i18n/format";
import { DEPLOY_STATUS, accessSummary, authSummary } from "@/domain/assistants";
import { t } from "../../i18n";
import Card from "../Card.vue";
import CommitLink from "../CommitLink.vue";

/** Datos técnicos de un entorno (URL, salud, autenticación, último despliegue), en su panel lateral. */
const props = defineProps<{ experimentId: string; deployment: DeploymentSummaryDto; nowMs: number; chatPath?: string | null; repo?: RepoConfigDto | null }>();

const api = useAssistantApi();
// último despliegue lanzado desde MemTrace (ADR-064)
const deploys = useAsync((signal) => api.listDeploys(props.experimentId, props.deployment.id, signal));
void deploys.run().catch(() => undefined);
const lastDeploy = computed(() => deploys.data.value?.[0] ?? null);
// el commit que corre hoy en el entorno: el último despliegue que terminó bien (el último intento puede estar en curso o haber fallado)
const deployed = computed(() => deploys.data.value?.find((x) => x.status === "succeeded") ?? null);

const d = computed(() => props.deployment);
const rows = computed<Array<[string, string]>>(() => [
  [t("deploymentCard.api"), d.value.apiUrl],
  [t("deploymentCard.health"), d.value.healthUrl ?? `${d.value.apiUrl.replace(/\/+$/, "")}/health`],
  [t("deploymentCard.latency"), d.value.healthLatencyMs !== null ? `${formatDuration(d.value.healthLatencyMs)}${d.value.healthCheckedAt ? ` · ${formatRelativeTime(d.value.healthCheckedAt, props.nowMs)}` : ""}` : d.value.healthCheckEnabled ? t("deploymentCard.no_check_yet") : t("deploymentCard.checks_off")],
  ...(props.chatPath ? ([[t("deploymentCard.chat"), chatUrl(d.value.apiUrl, props.chatPath)]] as Array<[string, string]>) : []),
  [t("deploymentCard.version"), d.value.version ?? "–"],
  ...(deployed.value ? ([[t("deploymentCard.deployed"), formatRelativeTime(deployed.value.createdAt, props.nowMs)]] as Array<[string, string]>) : []),
  ...(lastDeploy.value ? ([[t("deploymentCard.last_deploy"), `${DEPLOY_STATUS[lastDeploy.value.status]?.label ?? lastDeploy.value.status} · ${lastDeploy.value.commitSha.slice(0, 7)} · ${formatRelativeTime(lastDeploy.value.createdAt, props.nowMs)}${lastDeploy.value.gateBypassed ? ` · ${t("deploymentCard.evaluation_skipped")}` : ""}`]] as Array<[string, string]>) : []),
  ...(d.value.deployRef ? ([[t("deploymentCard.deploys_from"), d.value.deployRef]] as Array<[string, string]>) : []),
  [t("deploymentCard.auth"), authSummary(d.value)],
  [t("deploymentCard.access"), accessSummary(d.value)],
]);
const mono = computed(() => new Set([t("deploymentCard.api"), t("deploymentCard.health"), t("deploymentCard.chat"), t("deploymentCard.latency"), t("deploymentCard.version"), t("deploymentCard.deploys_from"), t("deploymentCard.last_deploy"), t("deploymentCard.deployed")]));
</script>

<template>
  <Card data-testid="deployment-details">
    <dl class="rows">
      <template v-for="[label, value] in rows" :key="label">
        <dt>{{ label }}</dt>
        <dd v-if="label === t('deploymentCard.deployed') && deployed" class="deployed" data-testid="deployed-commit"><CommitLink :revision="deployed.commitSha" :repo="repo" /><span class="muted">{{ value }}</span></dd>
        <dd v-else :class="{ mono: mono.has(label) }">{{ value }}</dd>
      </template>
    </dl>
  </Card>
</template>

<style scoped>
.rows { display: grid; grid-template-columns: minmax(90px, max-content) minmax(0, 1fr); gap: 8px 18px; margin: 0; font-size: var(--mt-fs-md); }
dt { color: var(--mt-muted); }
dd { margin: 0; overflow-wrap: anywhere; }
.deployed { display: flex; flex-wrap: wrap; gap: 8px; }
.muted { color: var(--mt-muted); }
.mono { font-family: var(--mt-mono); font-size: var(--mt-fs-sm); }
</style>
