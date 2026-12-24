<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { AlertEventDto, AlertRuleDto, AlertRuleWithStatusDto, BudgetViewDto } from "@contract";
import type { SavedCustomMetricDto } from "@/application/identity-api";
import { describeApiError } from "@/application/describe-api-error";
import { formatRelativeTime } from "../i18n/format";
import AlertRuleModal from "../components/AlertRuleModal.vue";
import BudgetModal from "../components/BudgetModal.vue";
import Button from "../components/Button.vue";
import Card from "../components/Card.vue";
import DataTable from "../components/DataTable.vue";
import Menu from "../components/Menu.vue";
import MenuItem from "../components/MenuItem.vue";
import Modal from "../components/Modal.vue";
import TabBar from "../components/TabBar.vue";
import IncidentRegister from "../components/IncidentRegister.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import Switch from "../components/Switch.vue";
import { EVENT_LABEL, KINDS, budgetTone, conditionText, emailedText, formatValue, kindOf, stateOf } from "../alert-format";
import { useIdentityApi } from "../composables/useIdentityApi";
import { usePermissions } from "../composables/usePermissions";
import { t, tp, dateLocale } from "../i18n";
import EmptyState from "../components/EmptyState.vue";

/**
 * Overview › Alerts (ADR-086): resumen y presupuesto mensual arriba; debajo, las reglas en una tabla agrupada por estado y,
 * en otras pestañas, el historial por días (?tab=history) y el registro de incidentes (?tab=incidents). Cualquiera que pueda leer el agente lo ve; crear, cambiar, pausar y borrar exige `alert:manage`.
 */
const route = useRoute();
const router = useRouter();
const api = useIdentityApi();
const { can } = usePermissions();
const experimentId = computed(() => route.params.experimentId as string);

const rules = ref<AlertRuleWithStatusDto[] | null>(null);
const events = ref<AlertEventDto[]>([]);
const nextCursor = ref<string | null>(null);
const budget = ref<BudgetViewDto | null>(null);
const charts = ref<SavedCustomMetricDto[]>([]);
const error = ref<string | null>(null);
const now = ref(Date.now());

const editing = ref<AlertRuleDto | "new" | null>(null);
const editingBudget = ref(false);
const confirmDelete = ref<AlertRuleDto | null>(null);
const confirmBudgetDelete = ref(false);
const actionError = ref<string | null>(null);
const loadingMore = ref(false);
const kindLabel = (metric: AlertRuleDto["metric"]) => KINDS.find((k) => k.value === kindOf(metric))?.label ?? "";

async function load() {
  try {
    const overview = await api.getAlerts(experimentId.value);
    rules.value = overview.rules;
    events.value = overview.events;
    // la primera página del historial viene con el resumen; «Show older» pide las siguientes
    nextCursor.value = overview.events.length >= 20 ? overview.events[overview.events.length - 1]!.id : null;
    budget.value = overview.budget;
    error.value = null;
    now.value = Date.now();
  } catch (e) {
    error.value = describeApiError(e as Error);
    if (rules.value === null) rules.value = [];
  }
}

async function loadCharts() {
  try {
    charts.value = await api.listCustomMetrics(experimentId.value);
  } catch {
    charts.value = [];
  }
}

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void load();
  void loadCharts();
  timer = setInterval(() => void load(), 60_000);
});
onBeforeUnmount(() => clearInterval(timer));
// el enlace a una alerta de otro agente (desde un incidente) reutiliza la página
watch(experimentId, (id) => {
  if (!id) return;
  rules.value = null;
  void load();
  void loadCharts();
});

const chartName = (rule: AlertRuleDto): string | null => (rule.customMetricId ? (charts.value.find((c) => c.id === rule.customMetricId)?.name ?? null) : null);
const ruleName = (id: string): string => rules.value?.find((r) => r.rule.id === id)?.rule.name ?? "(deleted alert)";
const metricOf = (id: string): AlertRuleDto["metric"] => rules.value?.find((r) => r.rule.id === id)?.rule.metric ?? "custom";

const isFiring = (r: AlertRuleWithStatusDto) => r.rule.enabled && r.status?.state === "firing";
const isPaused = (r: AlertRuleWithStatusDto) => !r.rule.enabled;
/** Lo que se está rompiendo va arriba; lo pausado, abajo. */
const groups = computed(() => {
  const all = rules.value ?? [];
  return [
    { key: "firing", label: t("alertsPage.firing"), items: all.filter(isFiring) },
    { key: "healthy", label: t("alertsPage.healthy"), items: all.filter((r) => !isFiring(r) && !isPaused(r)) },
    { key: "paused", label: t("alertsPage.paused"), items: all.filter(isPaused) },
  ];
});
const firingCount = computed(() => groups.value[0]!.items.length);
const healthyCount = computed(() => groups.value[1]!.items.length);
const pausedCount = computed(() => groups.value[2]!.items.length);
const columns = computed(() => (can("alert:manage") ? 7 : 5));

const tab = computed(() => (route.query.tab === "history" || route.query.tab === "incidents" ? route.query.tab : "alerts"));
const openIncidents = ref<number>();
const tabs = computed(() => [
  { id: "alerts", label: t("nav.alerts"), count: rules.value?.length },
  { id: "history", label: t("alertsPage.history") },
  { id: "incidents", label: t("incidents.title"), count: openIncidents.value },
]);
const selectTab = (id: string) => router.replace({ query: { tab: id === "alerts" ? undefined : id } });
/** Abre el alta de incidente con la alerta ya enlazada. */
const openIncident = (rule: AlertRuleDto) => router.push({ query: { tab: "incidents", new: "1", alert: rule.id, title: rule.name } });

const recipientsText = (n: number) => (n === 0 ? t("alertsPage.in_the_app_only") : tp("alertsPage.addresses", n));

async function saved() {
  editing.value = null;
  await load();
}

/** El interruptor pausa o reactiva la alerta con la misma regla, cambiando solo `enabled`. */
async function toggle(item: AlertRuleWithStatusDto) {
  actionError.value = null;
  const { id: _id, experimentId: _experiment, createdAt: _created, updatedAt: _updated, ...body } = item.rule;
  try {
    await api.updateAlertRule(experimentId.value, item.rule.id, { ...body, enabled: !item.rule.enabled });
    await load();
  } catch (e) {
    actionError.value = describeApiError(e as Error);
  }
}

async function remove(ruleId: string) {
  actionError.value = null;
  try {
    await api.deleteAlertRule(experimentId.value, ruleId);
    confirmDelete.value = null;
    await load();
  } catch (e) {
    actionError.value = describeApiError(e as Error);
  }
}

async function removeBudget() {
  actionError.value = null;
  try {
    await api.deleteBudget(experimentId.value);
    confirmBudgetDelete.value = false;
    await load();
  } catch (e) {
    actionError.value = describeApiError(e as Error);
  }
}

async function showOlder() {
  if (!nextCursor.value) return;
  loadingMore.value = true;
  try {
    const page = await api.listAlertEvents(experimentId.value, nextCursor.value);
    events.value = [...events.value, ...page.items];
    nextCursor.value = page.nextCursor;
  } catch (e) {
    actionError.value = describeApiError(e as Error);
  } finally {
    loadingMore.value = false;
  }
}

const when = (iso: string) => formatRelativeTime(iso, now.value);
const percentBar = computed(() => Math.min(100, Math.max(0, budget.value?.percent ?? 0)));

/** Los eventos agrupados por día, del más reciente al más antiguo. */
const history = computed(() => {
  const groups: Array<{ day: string; events: AlertEventDto[] }> = [];
  const today = new Date(now.value).toDateString();
  const yesterday = new Date(now.value - 86_400_000).toDateString();
  for (const e of events.value) {
    const d = new Date(e.at);
    const day = d.toDateString() === today ? t("alertsPage.today") : d.toDateString() === yesterday ? t("time.yesterday") : d.toLocaleDateString(dateLocale("en-GB"), { day: "numeric", month: "short", year: "numeric" });
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.events.push(e);
    else groups.push({ day, events: [e] });
  }
  return groups;
});
const EVENT_VERB = (kind: AlertEventDto["kind"]): string => ({ fired: t("alertsPage.went_over_its_limit"), reminder: t("alertsPage.is_still_over_its_limit"), resolved: t("alertsPage.is_back_to_normal") })[kind];
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.overview') }, { label: t('nav.alerts') }]" icon="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" :title="t('nav.alerts')">
      <Button v-if="can('alert:manage')" variant="primary" data-testid="new-alert" @click="editing = 'new'">{{ t("alertsPage.new_alert") }}</Button>
    </PageHeader>

    <p v-if="error" class="banner" role="alert">{{ error }}</p>
    <p v-if="actionError" class="banner" role="alert">{{ actionError }}</p>

    <div class="stats">
      <Card block class="stat" data-testid="firing-count" role="status">
        <span class="muted">{{ t("alertsPage.firing_now") }}</span>
        <span class="amount" :class="{ bad: firingCount > 0 }">{{ firingCount }}</span>
        <span class="muted">{{ tp("alertsPage.ofAlerts", rules?.length ?? 0) }}</span>
      </Card>
      <Card block class="stat">
        <span class="muted">{{ t("alertsPage.healthy") }}</span>
        <span class="amount">{{ healthyCount }}</span>
        <span class="muted">{{ tp("alertsPage.pausedCount", pausedCount) }}</span>
      </Card>

      <Card block class="stat budget" data-testid="alert-budget">
        <div class="stat-head">
          <span class="muted" :title="t('alertsPage.an_estimate_from_the_price_catalog')">{{ t("alertsPage.monthly_cost_budget") }}</span>
          <Button v-if="budget && can('alert:manage')" size="sm" variant="link" :aria-label="t('alertsPage.budget_actions')" data-testid="budget-menu">
            ⋯
            <Menu anchor="bottom right" self="top right" auto-close>
              <MenuItem data-testid="set-budget" @click="editingBudget = true">{{ t("alertsPage.edit") }}</MenuItem>
              <MenuItem danger data-testid="remove-budget" @click="confirmBudgetDelete = true">{{ t("alertsPage.remove_budget") }}</MenuItem>
            </Menu>
          </Button>
        </div>
        <div v-if="!budget" class="spend" data-testid="no-budget">
          <span class="muted">{{ t("alertsPage.no_budget_set_without_one_nobody") }}</span>
          <Button v-if="can('alert:manage')" variant="primary" size="sm" data-testid="set-budget" @click="editingBudget = true">{{ t("alertsPage.set_a_budget") }}</Button>
        </div>
        <template v-else>
          <div class="spend">
            <span class="amount">{{ formatValue("cost", budget.spentUsd) }}</span>
            <span class="muted">{{ t('alertsPage.of_budget_this_month_percent', { budget: formatValue("cost", budget.budget.monthlyUsd), percent: Math.round(budget.percent) }) }}</span>
            <Pill v-if="!budget.budget.enabled" tone="neutral">{{ t("alertsPage.paused") }}</Pill>
            <Pill v-else-if="budget.percent >= 100" tone="error" dot>{{ t("alertsPage.exceeded") }}</Pill>
            <Pill v-else-if="budget.percent >= budget.budget.warnPercent" tone="warn" dot>{{ t("alertsPage.warning") }}</Pill>
          </div>
          <div class="bar" role="progressbar" :aria-valuenow="Math.round(budget.percent)" aria-valuemin="0" aria-valuemax="100" :aria-label="t('alertsPage.budget_used')">
            <div class="fill" :class="`t-${budgetTone(budget.percent, budget.budget.warnPercent)}`" :style="{ width: `${percentBar}%` }" />
            <div class="mark" :style="{ left: `${budget.budget.warnPercent}%` }" :title="t('alertsPage.warning_at_percent', { percent: budget.budget.warnPercent })" />
          </div>
          <span class="muted" data-testid="forecast">
            <template v-if="budget.projectedUsd !== null">{{ t('alertsPage.at_this_pace_the_month_ends') }} <strong>{{ formatValue("cost", budget.projectedUsd) }}</strong>.</template>
            <template v-else>{{ t("alertsPage.the_forecast_appears_from_the_third") }}</template>
            {{ budget.budget.recipients.length ? tp("alertsPage.emailsGo", budget.budget.recipients.length) : t("alertsPage.nobody_is_emailed_add_an_address") }}
          </span>
        </template>
      </Card>
    </div>

    <TabBar :tabs="tabs" :model-value="tab" @update:model-value="selectTab" />

    <section v-if="tab === 'alerts'" class="rules" data-testid="alert-rules">
      <p v-if="!can('alert:manage')" class="muted">{{ t("alertsPage.you_can_see_them_changing_them") }}</p>

      <LoadingState v-if="rules === null" size="md" />
      <EmptyState v-else-if="rules.length === 0" variant="page" icon="notifications" :title="t('alertsPage.no_alerts_yet')" data-testid="no-alerts">
        <template v-if="can('alert:manage')">{{ t("alertsPage.start_with_one_on_the_error") }}</template>
        <template v-if="can('alert:manage')" #actions><Button variant="primary" data-testid="empty-new-alert" @click="editing = 'new'">{{ t("alertsPage.new_alert") }}</Button></template>
      </EmptyState>
      <template v-else>
        <DataTable>
          <thead>
            <tr>
              <th>{{ t("alertsPage.col_alert") }}</th>
              <th>{{ t("alertsPage.col_type") }}</th>
              <th class="num">{{ t("alertsPage.col_now") }}</th>
              <th class="num">{{ t("alertsPage.col_limit") }}</th>
              <th>{{ t("alertsPage.col_since") }}</th>
              <th v-if="can('alert:manage')">{{ t("alertsPage.col_on") }}</th>
              <th v-if="can('alert:manage')"></th>
            </tr>
          </thead>
          <tbody>
            <template v-for="g in groups" :key="g.key">
              <tr v-if="g.items.length" class="group">
                <th :colspan="columns" :class="{ bad: g.key === 'firing' }" scope="colgroup">{{ g.label }} · {{ g.items.length }}</th>
              </tr>
              <tr v-for="item in g.items" :key="item.rule.id" :data-testid="`rule-${item.rule.id}`">
                <td>
                  <div class="rule-name">
                    <span class="dot" :class="`t-${stateOf(item.rule, item.status).tone}`" :title="stateOf(item.rule, item.status).label" aria-hidden="true" />
                    <div class="rule-main">
                      <span class="strong">{{ item.rule.name }}</span>
                      <span class="muted">
                        {{ conditionText(item.rule, chartName(item.rule)) }} · {{ recipientsText(item.rule.recipients.length) }}
                        <!-- El estado se escribe solo cuando el grupo y el punto no bastan; si no, queda para lectores de pantalla -->
                        <span :class="{ 'sr-only': item.status?.state !== 'no_data' && item.status !== null }"> · {{ stateOf(item.rule, item.status).label }}</span>
                      </span>
                    </div>
                    <Button v-if="isFiring(item) && can('incident:manage')" class="open-incident" size="sm" :data-testid="`open-incident-${item.rule.id}`" @click="openIncident(item.rule)">{{ t("incidents.open_incident") }}</Button>
                  </div>
                </td>
                <td class="muted" :data-testid="`kind-${item.rule.id}`">{{ kindLabel(item.rule.metric) }}</td>
                <td class="num strong" :class="{ bad: isFiring(item) }">{{ item.status && item.rule.enabled ? formatValue(item.rule.metric, item.status.lastValue, item.rule.params) : "—" }}</td>
                <td class="num muted">{{ formatValue(item.rule.metric, item.rule.threshold, item.rule.params) }}</td>
                <td class="muted">{{ item.status && item.rule.enabled ? when(item.status.since) : "—" }}</td>
                <td v-if="can('alert:manage')">
                  <Switch :on="item.rule.enabled" :aria-label="t(item.rule.enabled ? 'alertsPage.pause_name' : 'alertsPage.resume_name', { name: item.rule.name })" data-testid="alert-switch" @click="toggle(item)" />
                </td>
                <td v-if="can('alert:manage')" class="num">
                  <Button size="sm" variant="link" :aria-label="t('alertsPage.actions_for_name', { name: item.rule.name })" :data-testid="`menu-${item.rule.id}`">
                    ⋯
                    <Menu anchor="bottom right" self="top right" auto-close>
                      <MenuItem data-testid="edit-alert" @click="editing = item.rule">{{ t("alertsPage.edit") }}</MenuItem>
                      <MenuItem danger data-testid="delete-alert" @click="confirmDelete = item.rule">{{ t("alertsPage.delete") }}</MenuItem>
                    </Menu>
                  </Button>
                </td>
              </tr>
            </template>
          </tbody>
        </DataTable>
        <span class="muted">{{ t("alertsPage.checked_every_5_minutes") }}</span>
      </template>
    </section>

    <IncidentRegister v-else-if="tab === 'incidents'" @count="openIncidents = $event" />

    <Card v-else block class="section" data-testid="alert-history">
      <EmptyState v-if="events.length === 0" variant="compact" icon="history">{{ t("alertsPage.nothing_has_fired_yet") }}</EmptyState>
      <div v-for="g in history" :key="g.day" class="day">
        <span class="day-title">{{ g.day }}</span>
        <div v-for="e in g.events" :key="e.id" class="event" data-testid="history-row">
          <span class="event-icon" :class="`t-${EVENT_LABEL[e.kind].tone}`" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path v-if="e.kind === 'resolved'" d="M20 6L9 17l-5-5" />
              <path v-else d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" />
            </svg>
          </span>
          <span><span class="strong">{{ ruleName(e.ruleId) }}</span> <span class="muted">{{ EVENT_VERB(e.kind) }}</span></span>
          <span class="event-value"><span class="strong">{{ formatValue(metricOf(e.ruleId), e.value) }}</span> <span class="muted">{{ t('alertsPage.vs_value', { value: formatValue(metricOf(e.ruleId), e.threshold) }) }}</span></span>
          <span class="muted event-mail">{{ emailedText(e.emailed, rules?.find((r) => r.rule.id === e.ruleId)?.rule.recipients.length ?? null) }}</span>
          <span class="faint event-when" :title="e.at">{{ when(e.at) }}</span>
        </div>
      </div>
      <Button v-if="nextCursor" :loading="loadingMore" data-testid="older" @click="showOlder">{{ t("alertsPage.show_older") }}</Button>
    </Card>

    <Modal v-if="confirmDelete" :title="t('alertsPage.delete_name', { name: confirmDelete.name })" @close="confirmDelete = null">
      <p>{{ t("alertsPage.delete_warning") }}</p>
      <template #footer>
        <Button @click="confirmDelete = null">{{ t("alertsPage.keep") }}</Button>
        <Button variant="danger" data-testid="confirm-delete" @click="remove(confirmDelete.id)">{{ t("alertsPage.delete_for_good") }}</Button>
      </template>
    </Modal>
    <Modal v-if="confirmBudgetDelete" :title="t('alertsPage.remove_budget')" @close="confirmBudgetDelete = false">
      <p>{{ t("alertsPage.remove_budget_warning") }}</p>
      <template #footer>
        <Button @click="confirmBudgetDelete = false">{{ t("alertsPage.keep") }}</Button>
        <Button variant="danger" data-testid="confirm-budget-delete" @click="removeBudget">{{ t("alertsPage.remove_for_good") }}</Button>
      </template>
    </Modal>

    <AlertRuleModal v-if="editing" :experiment-id="experimentId" :rule="editing === 'new' ? undefined : editing" :charts="charts" @close="editing = null" @saved="saved" />
    <BudgetModal v-if="editingBudget" :experiment-id="experimentId" :budget="budget" @close="editingBudget = false" @saved="editingBudget = false; load()" />
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; padding: 16px 24px 24px; background: var(--mt-bg); }
.section { display: flex; flex-direction: column; gap: 12px; padding: 18px 20px; }
h2 { margin: 0; font-size: var(--mt-fs-read); font-weight: 700; }
.sub { margin: 0; font-size: var(--mt-fs-sm); line-height: 1.5; color: var(--mt-muted); }
.muted { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.faint { font-size: var(--mt-fs-sm); color: var(--mt-faint, var(--mt-muted)); }
.strong { font-weight: 700; }
.banner { margin: 0; padding: 10px 14px; border-radius: var(--mt-radius-sm); background: var(--mt-err-bg, rgba(200, 40, 40, 0.1)); color: var(--mt-err-ink); font-size: var(--mt-fs-md); font-weight: 600; }

.stats { display: grid; grid-template-columns: 1fr 1fr 2fr; gap: 16px; }
@media (max-width: 1000px) { .stats { grid-template-columns: minmax(0, 1fr); } }
.stat { display: flex; flex-direction: column; gap: 6px; padding: 14px 20px; min-width: 0; }
.stat-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.bad { color: var(--mt-err-ink); }

.rules { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.rules :deep(.mt-table) { background: var(--mt-card); }
.group th { background: var(--mt-soft-2); }
.group th.bad { color: var(--mt-err-ink); }
.rule-name { display: flex; align-items: center; gap: 12px; }
.rule-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.open-incident { margin-left: auto; flex: none; }
.dot { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--mt-line); }
.dot.t-error { background: var(--mt-err-ink); }
.dot.t-ok { background: var(--mt-ok); }
.dot.t-warn { background: var(--mt-warn); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.spend { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.amount { font-size: var(--mt-fs-kpi); font-weight: 700; letter-spacing: -0.02em; }
.bar { position: relative; height: 10px; border-radius: 999px; background: var(--mt-soft, rgba(128, 128, 128, 0.18)); overflow: visible; }
.fill { height: 100%; border-radius: 999px; background: var(--mt-accent); }
.fill.t-warn { background: var(--mt-warn-ink, #b45309); }
.fill.t-error { background: var(--mt-err-ink, #b42318); }
.mark { position: absolute; top: -3px; width: 2px; height: 16px; background: var(--mt-ink); opacity: 0.45; }

.day { display: flex; flex-direction: column; }
.day-title { padding: 8px 0 6px; font-size: var(--mt-fs-sm); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--mt-muted); }
.event { display: grid; grid-template-columns: 28px minmax(0, 1fr) 200px 110px 130px; gap: 14px; align-items: center; min-height: 46px; border-top: 1px solid var(--mt-line); font-size: var(--mt-fs-md); }
@media (max-width: 1000px) { .event { grid-template-columns: 28px minmax(0, 1fr) auto; } .event-mail, .event-value { display: none; } }
.event-icon { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--mt-soft); color: var(--mt-muted); }
.event-icon.t-error { background: var(--mt-err-bg); color: var(--mt-err-ink); }
.event-icon.t-ok { background: var(--mt-ok-bg); color: var(--mt-ok-ink); }
.event-icon.t-warn { background: var(--mt-warn-bg); color: var(--mt-warn-ink); }
.event-value { font-variant-numeric: tabular-nums; }
.event-when { text-align: right; }
</style>
