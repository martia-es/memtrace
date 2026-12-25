<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useQuasar } from "quasar";
import { describeApiError } from "@/application/describe-api-error";
import type { DeploymentSummaryDto } from "@contract";
import { useAsync } from "../../composables/useAsync";
import { useAssistantApi } from "../../composables/useAssistantApi";
import { formatDuration } from "@/domain/format";
import { HEALTH_LABEL, HEALTH_TONE, accessSummary, formatUptime, uptimePercent } from "@/domain/assistants";
import { t } from "../../i18n";
import Button from "../Button.vue";
import Menu from "../Menu.vue";
import MenuItem from "../MenuItem.vue";
import StatusChip from "../StatusChip.vue";
import HealthBars from "./HealthBars.vue";

/** Un entorno en una fila de la cabecera: estado de /health, 24 h en barras y quién puede llamarlo (ADR-053). */
const props = defineProps<{ experimentId: string; deployment: DeploymentSummaryDto; canManage: boolean; nowMs: number; talkable?: boolean; deployable?: boolean }>();
const emit = defineEmits<{ open: []; edit: []; checked: []; talk: []; deploy: [] }>();

const api = useAssistantApi();
const $q = useQuasar();
const checking = ref(false);
const history = useAsync((signal) => api.getHealthHistory(props.experimentId, props.deployment.id, 24, signal));
onMounted(() => void history.run());
// un sondeo nuevo cambia `healthCheckedAt`: se vuelve a leer el historial
watch(() => props.deployment.healthCheckedAt, () => void history.run());
const checks = computed(() => history.data.value ?? []);

async function checkNow() {
  checking.value = true;
  try {
    await api.checkDeploymentNow(props.experimentId, props.deployment.id);
    emit("checked");
  } catch (error) {
    $q.notify({ message: t("deploymentCard.could_not_check_the_health_error", { error: describeApiError(error as Error) }), color: "negative", timeout: 4000 });
  } finally {
    checking.value = false;
  }
}
</script>

<template>
  <li class="env" :data-testid="`deployment-${deployment.environment.key}`">
    <div class="name">
      <b>{{ deployment.environment.label }}</b>
      <StatusChip :tone="HEALTH_TONE[deployment.healthStatus]" :label="HEALTH_LABEL[deployment.healthStatus]" />
    </div>
    <HealthBars class="health" :checks="checks" :now-ms="nowMs" />
    <div class="facts">
      <span><b>{{ formatUptime(uptimePercent(checks)) }}</b> {{ t("deploymentCard.uptime") }}</span>
      <span v-if="deployment.healthLatencyMs !== null">{{ t("assistantHero.latency", { value: formatDuration(deployment.healthLatencyMs) }) }}</span>
      <Button variant="link" class="access" :title="t('deploymentCard.show_who_can_call_it')" data-testid="open-access" @click="emit('open')">{{ accessSummary(deployment) }}</Button>
    </div>
    <Button variant="icon" size="sm" class="more" :loading="checking" :aria-label="t('assistantHero.env_more', { env: deployment.environment.label })" aria-haspopup="menu" data-testid="env-menu">
      <q-icon v-if="!checking" name="more_horiz" size="18px" />
      <Menu auto-close anchor="bottom right" self="top right" :offset="[0, 6]">
        <MenuItem v-if="deployable" data-testid="deploy" @click="emit('deploy')">{{ t("deploymentCard.deploy") }}</MenuItem>
        <MenuItem v-if="talkable" data-testid="talk" @click="emit('talk')">{{ t("deploymentCard.chat") }}</MenuItem>
        <MenuItem data-testid="env-details" @click="emit('open')">{{ t("deploymentCard.details") }}</MenuItem>
        <MenuItem v-if="canManage" data-testid="check-now" @click="checkNow">{{ t("deploymentCard.sync") }}</MenuItem>
        <MenuItem v-if="canManage" data-testid="edit-deployment" @click="emit('edit')">{{ t("deploymentCard.edit") }}</MenuItem>
      </Menu>
    </Button>
  </li>
</template>

<style scoped>
.env { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; row-gap: 6px; }
.name { display: flex; align-items: center; gap: 10px; }
.name b { font-weight: 800; }
.facts { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 14px; color: var(--mt-hero-muted); font-size: var(--mt-fs-sm); }
.facts b { color: var(--mt-hero-ink); font-size: var(--mt-fs-md); font-weight: 800; }
.facts .access { color: var(--mt-hero-ink); font-size: var(--mt-fs-sm); text-decoration: underline; text-underline-offset: 3px; }
.env .more, .env .more:hover { background: var(--mt-hero-soft); color: var(--mt-hero-ink); }
/* sobre el fondo oscuro la altura también dice el estado, no solo el color */
.health { height: 36px; }
.health :deep(.bar) { border-radius: 2px; background: var(--mt-hero-up); }
.health :deep(.bar.degraded) { height: 70%; background: var(--mt-warn); }
.health :deep(.bar.down) { height: 40%; background: var(--mt-highlight); }
.health :deep(.bar.unknown), .health :deep(.bar.none) { height: 14%; background: color-mix(in srgb, var(--mt-hero-ink) 35%, transparent); }
@media (max-width: 899px) {
  .env .more { grid-column: 2; grid-row: 1; }
  .health { grid-column: 1 / -1; grid-row: 2; }
  .facts { grid-column: 1 / -1; }
}
</style>
