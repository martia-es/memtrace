<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useQuasar } from "quasar";
import type { AssistantCardDto, ConnectionDto, ConnectionKindDto, ConnectionStatusDto } from "@contract";
import { describeApiError } from "@/application/describe-api-error";
import { useAsync } from "../../composables/useAsync";
import { useAssistantApi } from "../../composables/useAssistantApi";
import { useFilters } from "../../composables/useFilters";
import { formatCount, formatPercent } from "@/domain/format";
import { formatRelativeTime } from "../../i18n/format";
import { ORIGIN_LABEL, connectionOrigin, errorRate } from "@/domain/assistants";
import { RANGE_PRESETS, earliestCustomDay } from "@/domain/time-range";
import EmptyState from "../EmptyState.vue";
import ErrorBanner from "../ErrorBanner.vue";
import StatusChip from "../StatusChip.vue";
import DeclareConnectionModal from "./DeclareConnectionModal.vue";
import DriftRecipientsModal from "./DriftRecipientsModal.vue";
import Select from "../Select.vue";
import Button from "../Button.vue";
import LoadingState from "../LoadingState.vue";
import Menu from "../Menu.vue";
import MenuItem from "../MenuItem.vue";
import Modal from "../Modal.vue";
import Card from "../Card.vue";
import { t, tp } from "../../i18n";

/** Sección «Connections»: servidores MCP, tools y agentes, declarados y observados, como fichas con lo pendiente delante (ADR-053). */
const props = defineProps<{ card: AssistantCardDto; canManage: boolean; canGovern: boolean; nowMs: number; organizationId?: string | null }>();
const emit = defineEmits<{ changed: [] }>();

const api = useAssistantApi();
const $q = useQuasar();
const router = useRouter();
const filters = useFilters();
// el contador de llamadas sigue el rango global; el reloj no avanza solo, así que «Última hora» se recalcula al cambiar de rango
const connections = useAsync((signal) => api.listConnections(props.card.experimentId, filters.resolve(), signal));
watch(filters.rangeSig, () => void connections.run(), { immediate: true });

const declaring = ref(false);

// destinatarios del correo de conexiones sin aprobar; un fallo al leerlos no estorba a la sección
const recipients = useAsync((signal) => api.getDriftRecipients(props.card.experimentId, signal));
void recipients.run();
const editingRecipients = ref(false);

// al aprobar un agente visto en trazas se puede decir cuál del catálogo es
const catalog = useAsync((signal) => (props.canGovern && props.organizationId ? api.listCatalog(props.organizationId, signal) : Promise.resolve([])));
watch(() => props.organizationId, () => void catalog.run(), { immediate: true });
const peerOptions = computed(() => (catalog.data.value ?? []).filter((a) => a.experimentId !== props.card.experimentId).map((a) => ({ label: a.name, value: a.experimentId })));
const peers = ref<Record<string, string>>({});
const busy = ref(false);

type StatusFilter = "all" | ConnectionStatusDto;
const filter = ref<StatusFilter>("all");
const KIND_ICON: Record<ConnectionKindDto, string> = { mcp_server: "dns", tool: "build", agent: "smart_toy" };
const kindLabel = (k: ConnectionKindDto) => (k === "mcp_server" ? t("assistantConnections.kind_mcp_server") : k === "tool" ? t("assistantConnections.kind_tool") : t("assistantConnections.kind_agent"));
const STATUS = {
  approved: { tone: "ok", get label() { return t("assistantConnections.approved"); } },
  pending: { tone: "warn", get label() { return t("assistantConnections.pending_review"); } },
  blocked: { tone: "error", get label() { return t("assistantConnections.blocked"); } },
} as const;

// lo que espera una decisión va primero; el resto conserva su orden
const all = computed(() => [...(connections.data.value ?? [])].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending")));
const tabs = computed(() => [
  { id: "all" as const, label: t("assistantConnections.filter_all"), n: all.value.length },
  ...(["pending", "approved", "blocked"] as const).map((id) => ({ id, label: STATUS[id].label, n: all.value.filter((c) => c.status === id).length })),
]);
const shown = computed(() => (filter.value === "all" ? all.value : all.value.filter((c) => c.status === filter.value)));
defineExpose({ showPending: () => (filter.value = "pending") });

// vincular un agente visto en trazas a uno del catálogo, y aprobarlo, en un paso
const linking = ref<ConnectionDto | null>(null);
const canLink = (c: ConnectionDto) => props.canGovern && c.kind === "agent" && !c.peerExperimentId && c.status !== "approved" && peerOptions.value.length > 0;
async function linkAndApprove() {
  const c = linking.value;
  linking.value = null;
  if (c) await decide(c, "approved");
}
const openEvidence = (traceId: string) => void router.push({ name: "trace", params: { experimentId: props.card.experimentId, traceId } });

// selector de rango: los presets de la barra global en un desplegable (un rango propio abre fechas)
const rangeLabel = computed(() => {
  if (filters.range.value === "custom" && filters.customRange.value) {
    const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    return `${fmt(filters.customRange.value.from)} – ${fmt(filters.customRange.value.to)}`;
  }
  return t(`range.${filters.range.value === "custom" ? "1h" : filters.range.value}`);
});
const earliestDay = earliestCustomDay(Date.now());
const from = ref(filters.customRange.value?.from ?? "");
const to = ref(filters.customRange.value?.to ?? "");
const customValid = computed(() => Boolean(from.value) && Boolean(to.value) && from.value <= to.value && from.value >= earliestDay);
const rangeMenu = ref<{ hide: () => void } | null>(null);
function pick(key: (typeof RANGE_PRESETS)[number]["key"]) {
  filters.setRange(key);
  rangeMenu.value?.hide();
}
function applyCustom() {
  filters.setCustomRange({ from: from.value, to: to.value });
  rangeMenu.value?.hide();
}

async function guarded(action: () => Promise<unknown>, failure: string) {
  busy.value = true;
  try {
    await action();
    await connections.run();
    emit("changed");
  } catch (error) {
    $q.notify({ message: `${failure}: ${describeApiError(error as Error)}`, color: "negative", timeout: 4000 });
  } finally {
    busy.value = false;
  }
}
const decide = (c: ConnectionDto, status: ConnectionStatusDto) => guarded(() => api.decideConnection(props.card.experimentId, c.id, status, null, status === "approved" ? (peers.value[c.id] ?? null) : null), t("assistantConnections.could_not_save_the_decision"));
const undeclare = (c: ConnectionDto) => guarded(() => api.undeclareConnection(props.card.experimentId, c.id), t("assistantConnections.could_not_remove_the_declaration"));
const sync = () =>
  guarded(async () => {
    const { observed } = await api.syncConnections(props.card.experimentId);
    $q.notify({ message: observed === 0 ? t("assistantConnections.no_tool_calls_found_in_the") : t("assistantConnections.count_tools_found_in_traces", { count: observed }), color: "primary", timeout: 3000 });
  }, t("assistantConnections.could_not_read_traces"));
</script>

<template>
  <Card as="section" class="connections">
    <header class="head">
      <h2>{{ t("assistantConnections.title") }}</h2>
      <Button variant="link" class="range" aria-haspopup="listbox" data-testid="calls-range">
        <span class="muted">{{ t("assistantConnections.calls_in") }}</span>{{ rangeLabel }}<q-icon name="expand_more" size="16px" />
        <Menu ref="rangeMenu" anchor="bottom right" self="top right" :offset="[0, 6]">
          <div class="menu">
            <Button v-for="p in RANGE_PRESETS" :key="p.key" variant="link" class="opt" :aria-pressed="p.key === filters.range.value" @click="pick(p.key)">{{ t(`range.${p.key}`) }}</Button>
            <form class="custom" @submit.prevent="customValid && applyCustom()">
              <label>{{ t("filter.from") }} <input v-model="from" type="date" :min="earliestDay" :max="to || undefined" required /></label>
              <label>{{ t("filter.to") }} <input v-model="to" type="date" :min="from || earliestDay" required /></label>
              <Button variant="primary" size="sm" type="submit" :disabled="!customValid">{{ t("common.apply") }}</Button>
            </form>
          </div>
        </Menu>
      </Button>
      <Button v-if="canManage" variant="icon" size="sm" :aria-label="t('assistantConnections.more')" aria-haspopup="menu" data-testid="connections-menu">
        <q-icon name="add" size="18px" />
        <Menu auto-close anchor="bottom right" self="top right" :offset="[0, 6]">
          <MenuItem data-testid="declare" :title="t('assistantConnections.declare_hint')" @click="declaring = true">{{ t("assistantConnections.declare_connection") }}</MenuItem>
          <MenuItem data-testid="find-tools" :disabled="busy" :title="t('assistantConnections.find_hint')" @click="sync">{{ t("assistantConnections.find_tools_in_traces") }}</MenuItem>
          <MenuItem data-testid="drift-recipients" :disabled="!recipients.data.value" @click="editingRecipients = true">{{ t("driftRecipients.label") }} {{ recipients.data.value?.recipients.length ? tp("driftRecipients.count", recipients.data.value.recipients.length) : t("driftRecipients.add") }}</MenuItem>
        </Menu>
      </Button>
    </header>
    <div class="seg" role="group" :aria-label="t('assistantConnections.filter_by_status')">
        <Button v-for="f in tabs" :key="f.id" variant="link" class="seg-btn" :aria-pressed="filter === f.id" :data-testid="`filter-${f.id}`" @click="filter = f.id">{{ f.label }}<span class="n">{{ f.n }}</span></Button>
      </div>

    <ErrorBanner v-if="connections.error.value" :error="connections.error.value" @retry="connections.run()" />
    <LoadingState v-else-if="connections.loading.value && !connections.data.value" size="md" />
    <EmptyState v-else-if="all.length === 0" icon="hub" :title="t('assistantConnections.no_connections_yet')">
      {{ t("assistantConnections.declare_what_this_assistant_should_use") }}
    </EmptyState>
    <p v-else-if="shown.length === 0" class="muted">{{ t("assistantConnections.none_in_filter") }}</p>
    <ul v-else class="grid">
      <li v-for="c in shown" :key="c.id" class="conn" :class="c.status" :data-testid="`connection-${c.id}`" :data-kind="c.kind">
        <div class="top">
          <span class="icon" aria-hidden="true"><q-icon :name="KIND_ICON[c.kind]" size="18px" /></span>
          <div class="id">
            <span class="name" :title="c.name">{{ c.name }}</span>
            <span class="muted">{{ kindLabel(c.kind) }}<template v-if="c.kind === 'tool'"> · {{ c.via ?? t("assistantConnections.local_function") }}</template><template v-if="c.kind === 'agent' && !c.peerExperimentId"> · {{ t("assistantConnections.not_in_catalog") }}</template></span>
          </div>
          <Button variant="icon" size="sm" :aria-label="t('assistantHero.connection_more', { name: c.name })" aria-haspopup="menu" :data-testid="`connection-menu-${c.id}`">
            <q-icon name="more_horiz" size="18px" />
            <Menu auto-close anchor="bottom right" self="top right" :offset="[0, 6]">
              <p class="about">{{ ORIGIN_LABEL[connectionOrigin(c)] }}<br />{{ t("assistantConnections.last_seen") }}: {{ c.lastSeenAt ? formatRelativeTime(c.lastSeenAt, nowMs) : t("assistantConnections.never") }}</p>
              <MenuItem v-if="c.evidenceTraceId" :data-testid="`evidence-${c.id}`" @click="openEvidence(c.evidenceTraceId)">{{ t("assistantConnections.open_evidence") }}</MenuItem>
              <MenuItem v-if="canLink(c)" :data-testid="`link-${c.id}`" @click="linking = c">{{ t("assistantConnections.link_to_catalog") }}</MenuItem>
              <MenuItem v-if="canGovern && c.status === 'blocked'" :disabled="busy" @click="decide(c, 'approved')">{{ t("assistantConnections.approve") }}</MenuItem>
              <MenuItem v-if="canGovern && c.status !== 'blocked'" danger :disabled="busy" :data-testid="`block-${c.id}`" @click="decide(c, 'blocked')">{{ t("assistantConnections.block") }}</MenuItem>
              <MenuItem v-if="canManage && c.declared" :disabled="busy" @click="undeclare(c)">{{ t("assistantConnections.remove_declaration") }}</MenuItem>
            </Menu>
          </Button>
        </div>
        <div class="foot">
          <span class="muted">
            <template v-if="c.usage">{{ t("assistantConnections.calls_count", { count: formatCount(c.usage.calls) }) }}<template v-if="errorRate(c.usage) !== null"> · <span :class="{ bad: errorRate(c.usage)! >= 0.02 }">{{ t("assistantConnections.error_rate", { rate: formatPercent(errorRate(c.usage)!) }) }}</span></template></template>
            <template v-else-if="c.kind === 'agent'">{{ t("assistantConnections.not_measured_yet") }}</template>
            <template v-else>–</template>
          </span>
          <Button v-if="canGovern && c.status === 'pending'" size="sm" class="approve" :disabled="busy" @click="decide(c, 'approved')">{{ t("assistantConnections.approve") }}</Button>
          <StatusChip v-else :tone="STATUS[c.status].tone" :label="STATUS[c.status].label" />
        </div>
      </li>
    </ul>
    <DriftRecipientsModal v-if="editingRecipients" :experiment-id="card.experimentId" :recipients="recipients.data.value?.recipients ?? []" @close="editingRecipients = false" @saved="recipients.run()" />
    <DeclareConnectionModal v-if="declaring" :experiment-id="card.experimentId" @close="declaring = false" @saved="connections.run(); emit('changed')" />
    <Modal v-if="linking" :title="`${t('assistantConnections.link_to_catalog')}: ${linking.name}`" @close="linking = null">
      <Select :model-value="peers[linking.id] ?? null" :options="peerOptions" :placeholder="t('assistantConnections.link_to_catalog')" :aria-label="t('assistantConnections.link_to_catalog')" :data-testid="`peer-${linking.id}`" @update:model-value="peers[linking.id] = $event" />
      <template #footer>
        <Button variant="primary" :disabled="!peers[linking.id]" data-testid="link-approve" @click="linkAndApprove">{{ t("assistantConnections.link_and_approve") }}</Button>
      </template>
    </Modal>
  </Card>
</template>

<style scoped>
.connections { gap: 14px; padding: 20px; }
.head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.head h2 { flex: 1; margin: 0; font-size: var(--mt-fs-lg); font-weight: 800; }
.muted { color: var(--mt-muted); font-size: var(--mt-fs-sm); }
.seg { display: flex; align-self: flex-start; max-width: 100%; height: 30px; overflow-x: auto; border: 1px solid var(--mt-line); border-radius: var(--mt-radius-sm); background: var(--mt-card); }
.seg .seg-btn { display: flex; align-items: center; gap: 6px; padding: 0 12px; font: inherit; font-size: var(--mt-fs-md); font-weight: 700; color: var(--mt-muted); background: transparent; border: 0; cursor: pointer; }
.seg .seg-btn[aria-pressed="true"] { background: var(--mt-accent-tint); color: var(--mt-accent-text); }
.seg .n { padding: 0 5px; border-radius: 4px; background: var(--mt-bg); font-size: var(--mt-fs-sm); font-weight: 800; }
.head .range { display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px 0 12px; font: inherit; font-size: var(--mt-fs-md); font-weight: 700; color: var(--mt-ink); background: var(--mt-card); border: 1px solid var(--mt-line); border-radius: var(--mt-radius-sm); cursor: pointer; }
.range .muted { font-weight: 600; }
.menu { display: flex; flex-direction: column; gap: 2px; padding: 6px; min-width: 190px; }
.menu .opt { text-align: left; padding: 6px 10px; font: inherit; font-size: var(--mt-fs-md); font-weight: 600; color: var(--mt-ink); background: transparent; border: 0; border-radius: var(--mt-radius-xs); cursor: pointer; }
.menu .opt:hover { background: var(--mt-bg); }
.menu .opt[aria-pressed="true"] { background: var(--mt-accent-tint); color: var(--mt-accent-text); }
.custom { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; padding: 10px 6px 4px; border-top: 1px solid var(--mt-line); font-size: var(--mt-fs-sm); }
.custom label { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
.conn { display: flex; flex-direction: column; justify-content: space-between; gap: 12px; min-width: 0; padding: 14px; background: var(--mt-bg); border-radius: var(--mt-radius); }
.conn.pending { background: var(--mt-highlight-soft); }
.top { display: flex; align-items: flex-start; gap: 10px; }
.icon { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: var(--mt-radius); background: var(--mt-accent); color: var(--mt-accent-ink); }
.pending .icon { background: var(--mt-highlight-ink); color: var(--mt-highlight-soft); }
.blocked .icon { background: var(--mt-muted); color: var(--mt-card); }
.id { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.name { font-weight: 700; font-size: var(--mt-fs-md); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 30px; }
.foot .approve, .foot .approve:hover { background: var(--mt-highlight-ink); border-color: var(--mt-highlight-ink); color: var(--mt-highlight-soft); }
.bad { font-weight: 700; color: var(--mt-err-ink); }
p.muted { margin: 0; }
.about { margin: 0; padding: 8px 12px; font-size: var(--mt-fs-sm); line-height: 1.5; color: var(--mt-muted); }
</style>
