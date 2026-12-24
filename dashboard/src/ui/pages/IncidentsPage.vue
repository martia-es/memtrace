<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { IncidentBody, IncidentDetailDto, IncidentDto, IncidentListDto } from "@contract";
import { describeApiError } from "@/application/describe-api-error";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import Button from "../components/Button.vue";
import Card from "../components/Card.vue";
import DataTable from "../components/DataTable.vue";
import EmptyState from "../components/EmptyState.vue";
import FormField from "../components/FormField.vue";
import LoadingState from "../components/LoadingState.vue";
import Modal from "../components/Modal.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import Select from "../components/Select.vue";
import TabBar from "../components/TabBar.vue";
import TextInput from "../components/TextInput.vue";
import { useIdentityApi } from "../composables/useIdentityApi";
import { usePermissions } from "../composables/usePermissions";
import { t } from "../i18n";
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES, daysLeft, deadlineText, isPending, severityLabel, shortDate, statusLabel, statusTone } from "../incident-format";

/**
 * Overview › Alerts › Incidents (ADR-112): los incidentes graves de todos los agentes de la organización que la persona puede
 * ver, con la cuenta atrás para notificar (AI Act, art. 73). `?incident=` abre una ficha y `?new=1&alert=` el alta desde una alerta.
 */
const route = useRoute();
const router = useRouter();
const api = useIdentityApi();
const { can } = usePermissions();
const current = inject(CURRENT_EXPERIMENT, computed(() => null));
const experimentId = computed(() => route.params.experimentId as string);
const organizationId = computed(() => current.value?.organizationId ?? "");

const list = ref<IncidentListDto | null>(null);
const detail = ref<IncidentDetailDto | null>(null);
const description = ref<string | number>("");
const error = ref<string | null>(null);
const now = ref(Date.now());

const items = computed(() => list.value?.items ?? []);
const agents = computed(() => list.value?.agents ?? []);
const pending = computed(() => items.value.filter(isPending).sort((a, b) => a.dueAt.localeCompare(b.dueAt)));
/** Primero lo que está corriendo, por urgencia; debajo, lo ya resuelto. */
const rows = computed(() => [...pending.value, ...items.value.filter((i) => !isPending(i))]);
const notifiedThisYear = computed(() => items.value.filter((i) => i.notifiedAt && new Date(i.notifiedAt).getFullYear() === new Date(now.value).getFullYear()).length);
const nextDeadline = computed(() => (pending.value[0] ? deadlineText(pending.value[0], now.value) : "—"));

const tabs = computed(() => [
  { id: "alerts", label: t("nav.alerts") },
  { id: "incidents", label: t("incidents.title"), count: list.value ? pending.value.length : undefined },
]);
function selectTab(id: string) {
  if (id === "alerts") void router.push({ name: "alerts", params: { experimentId: experimentId.value } });
}

const selectedId = computed(() => (typeof route.query.incident === "string" ? route.query.incident : null));
const select = (id: string) => router.replace({ query: { incident: id } });

async function load() {
  if (!organizationId.value) return;
  try {
    list.value = await api.listIncidents(organizationId.value);
    error.value = null;
    now.value = Date.now();
  } catch (e) {
    error.value = describeApiError(e as Error);
    list.value ??= { items: [], agents: [] };
  }
}

async function loadDetail() {
  if (!organizationId.value || !selectedId.value) {
    detail.value = null;
    return;
  }
  try {
    detail.value = await api.getIncident(organizationId.value, selectedId.value);
    description.value = detail.value.incident.description;
  } catch (e) {
    detail.value = null;
    error.value = describeApiError(e as Error);
  }
}

watch(organizationId, () => void load(), { immediate: true });
watch([organizationId, selectedId], () => void loadDetail(), { immediate: true });

async function update(body: IncidentBody) {
  const id = detail.value?.incident.id;
  if (!id) return;
  try {
    await api.updateIncident(organizationId.value, id, body);
    error.value = null;
    await Promise.all([load(), loadDetail()]);
  } catch (e) {
    error.value = describeApiError(e as Error);
  }
}

// ------------------------------------------------------------ alta

interface Form {
  experimentId: string;
  title: string | number;
  severity: IncidentDto["severity"];
  ownerUserId: string;
  awareAt: string | number;
  description: string | number;
  alertRuleId: string | null;
}
const form = ref<Form | null>(null);
const formError = ref<string | null>(null);
const saving = ref(false);
/** `datetime-local` usa la hora local sin zona. */
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function openForm(title = "", alertRuleId: string | null = null) {
  const own = agents.value.find((a) => a.experimentId === experimentId.value) ?? agents.value[0];
  formError.value = null;
  form.value = { experimentId: own?.experimentId ?? "", title, severity: "unassessed", ownerUserId: "", awareAt: localNow(), description: "", alertRuleId };
}
// desde «Open incident» de una alerta: el alta se abre sola cuando ya se sabe qué agentes se pueden gestionar
watch(
  [() => route.query.new, list],
  ([isNew, loaded]) => {
    if (!isNew || !loaded || form.value) return;
    openForm(String(route.query.title ?? ""), typeof route.query.alert === "string" ? route.query.alert : null);
    void router.replace({ query: {} });
  },
  { immediate: true },
);

const people = (id: string) => [{ label: t("incidents.unassigned"), value: "" }, ...(agents.value.find((a) => a.experimentId === id)?.people.map((p) => ({ label: p.name, value: p.userId })) ?? [])];
const severityOptions = computed(() => INCIDENT_SEVERITIES.map((s) => ({ label: severityLabel(s), value: s })));
const statusOptions = computed(() => INCIDENT_STATUSES.map((s) => ({ label: statusLabel(s), value: s })));

async function create() {
  const f = form.value!;
  saving.value = true;
  try {
    const created = await api.createIncident(organizationId.value, {
      experimentId: f.experimentId,
      title: String(f.title),
      severity: f.severity,
      ownerUserId: f.ownerUserId || null,
      awareAt: new Date(f.awareAt).toISOString(),
      description: String(f.description),
      alertRuleId: f.alertRuleId,
    });
    form.value = null;
    await load();
    await select(created.id);
  } catch (e) {
    formError.value = describeApiError(e as Error);
  } finally {
    saving.value = false;
  }
}

// ------------------------------------------------------------ destinatarios

const recipients = ref<string | number | null>(null);
const recipientsError = ref<string | null>(null);
async function openRecipients() {
  recipientsError.value = null;
  try {
    recipients.value = (await api.getIncidentRecipients(organizationId.value)).emails.join("\n");
  } catch (e) {
    error.value = describeApiError(e as Error);
  }
}
async function saveRecipients() {
  try {
    await api.setIncidentRecipients(organizationId.value, String(recipients.value ?? "").split(/[\s,;]+/).filter(Boolean));
    recipients.value = null;
  } catch (e) {
    recipientsError.value = describeApiError(e as Error);
  }
}

function openReport() {
  if (!detail.value) return;
  const { href } = router.resolve({ name: "incident-report", params: { organizationId: organizationId.value, incidentId: detail.value.incident.id } });
  window.open(href, "_blank", "noopener");
}
const eventText = (kind: string) => (kind === "opened" ? t("incidents.event.opened") : t("incidents.event.changed", { field: t(`incidents.field.${kind}` as "incidents.field.title") }));
const eventDetail = (kind: string, value: string): string => (kind === "severity" ? severityLabel(value as IncidentDto["severity"]) : kind === "status" ? statusLabel(value as IncidentDto["status"]) : kind === "awareAt" ? shortDate(value) : value);
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.overview') }, { label: t('incidents.title') }]" :title="t('incidents.title')">
      <Button v-if="can('governance:manage')" data-testid="incident-recipients" @click="openRecipients">{{ t("incidents.recipients") }}</Button>
      <Button v-if="agents.length" variant="primary" data-testid="new-incident" @click="openForm()">{{ t("incidents.new") }}</Button>
    </PageHeader>

    <p v-if="error" class="banner" role="alert">{{ error }}</p>

    <div class="stats">
      <Card block class="stat"><span class="muted">{{ t("incidents.open") }}</span><span class="amount" data-testid="open-count">{{ pending.length }}</span></Card>
      <Card block class="stat"><span class="muted">{{ t("incidents.next_deadline") }}</span><span class="amount" :class="{ bad: pending.length > 0 }">{{ nextDeadline }}</span></Card>
      <Card block class="stat"><span class="muted">{{ t("incidents.notified_this_year") }}</span><span class="amount">{{ notifiedThisYear }}</span></Card>
    </div>

    <TabBar :tabs="tabs" model-value="incidents" @update:model-value="selectTab" />

    <LoadingState v-if="list === null" size="md" />
    <EmptyState v-else-if="rows.length === 0" variant="page" icon="notifications" :title="t('incidents.empty')" data-testid="no-incidents">{{ t("incidents.empty_help") }}</EmptyState>
    <div v-else class="split">
      <DataTable>
        <thead>
          <tr>
            <th>{{ t("incidents.incident") }}</th>
            <th>{{ t("incidents.severity") }}</th>
            <th>{{ t("incidents.status") }}</th>
            <th class="num">{{ t("incidents.notify_in") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="i in rows" :key="i.id" :class="{ selected: i.id === selectedId }" :data-testid="`incident-${i.id}`">
            <td>
              <Button variant="link" class="name" :data-testid="`open-${i.id}`" @click="select(i.id)">{{ i.title }}</Button>
              <div class="muted">{{ i.experimentName }}<template v-if="i.riskLevel === 'high'"> · {{ t("incidents.high_risk") }}</template> · {{ i.ownerName ?? t("incidents.unassigned") }}</div>
            </td>
            <td><Pill :tone="i.severity === 'unassessed' ? 'warn' : 'error'">{{ severityLabel(i.severity) }}</Pill></td>
            <td><Pill :tone="statusTone(i.status)">{{ statusLabel(i.status) }}</Pill></td>
            <td class="num strong" :class="{ bad: isPending(i) && daysLeft(i, now) <= 2 }">{{ deadlineText(i, now) }}</td>
          </tr>
        </tbody>
      </DataTable>

      <Card as="aside" gap="md" padding="lg" data-testid="incident-detail">
        <span v-if="!detail" class="muted">{{ t("incidents.select") }}</span>
        <template v-else>
          <h2>{{ detail.incident.title }}</h2>
          <div v-if="isPending(detail.incident)" class="countdown">
            <span class="amount">{{ deadlineText(detail.incident, now) }}</span>
            <span>{{ t("incidents.due", { date: shortDate(detail.incident.dueAt), aware: shortDate(detail.incident.awareAt) }) }}</span>
            <span v-if="detail.incident.riskLevel !== 'high'">{{ t("incidents.guidance_only") }}</span>
          </div>
          <span class="muted">{{ t("incidents.agent") }}: {{ detail.incident.experimentName }}</span>
          <template v-if="detail.incident.canManage">
            <FormField :label="t('incidents.owner')" as="div">
              <Select :model-value="detail.incident.ownerUserId ?? ''" :options="people(detail.incident.experimentId)" data-testid="detail-owner" @update:model-value="(v: string) => update({ ownerUserId: v || null })" />
            </FormField>
            <FormField :label="t('incidents.severity')" as="div">
              <Select :model-value="detail.incident.severity" :options="severityOptions" data-testid="detail-severity" @update:model-value="(v) => update({ severity: v })" />
            </FormField>
            <FormField :label="t('incidents.status')" as="div">
              <Select :model-value="detail.incident.status" :options="statusOptions" data-testid="detail-status" @update:model-value="(v) => update({ status: v })" />
            </FormField>
            <FormField :label="t('incidents.what_happened')">
              <TextInput v-model="description" multiline :rows="4" data-testid="detail-description" />
            </FormField>
            <Button v-if="description !== detail.incident.description" size="sm" data-testid="save-description" @click="update({ description: String(description) })">{{ t("incidents.save_description") }}</Button>
          </template>
          <template v-else>
            <span class="muted">{{ t("incidents.owner") }}: {{ detail.incident.ownerName ?? t("incidents.unassigned") }} · {{ severityLabel(detail.incident.severity) }} · {{ statusLabel(detail.incident.status) }}</span>
            <p>{{ detail.incident.description }}</p>
          </template>

          <div class="block">
            <span class="muted">{{ t("incidents.evidence") }}</span>
            <router-link v-if="detail.incident.alertName" :to="{ name: 'alerts', params: { experimentId: detail.incident.experimentId } }">{{ t("incidents.alert", { name: detail.incident.alertName }) }}</router-link>
            <router-link v-for="id in detail.incident.traceIds" :key="id" :to="{ name: 'trace', params: { experimentId: detail.incident.experimentId, traceId: id } }">{{ t("incidents.trace", { id: id.slice(0, 8) }) }}</router-link>
            <span v-if="!detail.incident.alertName && !detail.incident.traceIds.length" class="muted">{{ t("incidents.no_evidence") }}</span>
          </div>
          <div class="block">
            <span class="muted">{{ t("incidents.history") }}</span>
            <span v-for="(e, n) in detail.events" :key="n" class="event"><span class="muted">{{ shortDate(e.at) }}</span> {{ e.actor }} {{ eventText(e.kind) }}<template v-if="e.detail">: {{ eventDetail(e.kind, e.detail) }}</template></span>
          </div>
          <div class="actions">
            <Button variant="primary" data-testid="export-report" @click="openReport">{{ t("incidents.export") }}</Button>
            <Button v-if="detail.incident.canManage && isPending(detail.incident)" data-testid="mark-notified" @click="update({ status: 'notified' })">{{ t("incidents.mark_notified") }}</Button>
          </div>
          <span class="muted">{{ t("incidents.nothing_sent") }}</span>
        </template>
      </Card>
    </div>

    <Modal v-if="form" :title="t('incidents.new')" medium @close="form = null">
      <div class="form">
        <p v-if="formError" class="banner" role="alert">{{ formError }}</p>
        <FormField :label="t('incidents.title_field')"><TextInput v-model="form.title" data-testid="form-title" /></FormField>
        <FormField :label="t('incidents.agent')" as="div">
          <Select v-model="form.experimentId" :options="agents.map((a) => ({ label: a.name, value: a.experimentId }))" :disabled="form.alertRuleId !== null" data-testid="form-agent" />
        </FormField>
        <FormField :label="t('incidents.severity')" as="div"><Select v-model="form.severity" :options="severityOptions" data-testid="form-severity" /></FormField>
        <FormField :label="t('incidents.owner')" as="div"><Select v-model="form.ownerUserId" :options="people(form.experimentId)" data-testid="form-owner" /></FormField>
        <FormField :label="t('incidents.aware_at')"><TextInput v-model="form.awareAt" type="datetime-local" data-testid="form-aware" /></FormField>
        <FormField :label="t('incidents.what_happened')"><TextInput v-model="form.description" multiline :rows="4" /></FormField>
      </div>
      <template #footer>
        <Button @click="form = null">{{ t("incidents.cancel") }}</Button>
        <Button variant="primary" :loading="saving" :disabled="!String(form.title).trim() || !form.experimentId" data-testid="create-incident" @click="create">{{ t("incidents.create") }}</Button>
      </template>
    </Modal>

    <Modal v-if="recipients !== null" :title="t('incidents.recipients')" @close="recipients = null">
      <p v-if="recipientsError" class="banner" role="alert">{{ recipientsError }}</p>
      <FormField :label="t('incidents.recipients')" :hint="t('incidents.recipients_help')"><TextInput v-model="recipients" multiline :rows="4" data-testid="recipients-text" /></FormField>
      <template #footer>
        <Button @click="recipients = null">{{ t("incidents.cancel") }}</Button>
        <Button variant="primary" data-testid="save-recipients" @click="saveRecipients">{{ t("incidents.save") }}</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; padding: 16px 24px 24px; background: var(--mt-bg); }
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.stat { display: flex; flex-direction: column; gap: 6px; padding: 14px 20px; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 16px; align-items: start; }
@media (max-width: 1100px) { .split, .stats { grid-template-columns: minmax(0, 1fr); } }
h2 { margin: 0; font-size: var(--mt-fs-read); font-weight: 700; }
p { margin: 0; }
.muted { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.strong, .name { font-weight: 700; }
.amount { font-size: var(--mt-fs-kpi); font-weight: 700; }
.bad { color: var(--mt-err-ink); }
.selected { background: var(--mt-soft-2); }
.banner { margin: 0; padding: 10px 14px; border-radius: var(--mt-radius-sm); background: var(--mt-err-bg); color: var(--mt-err-ink); font-weight: 600; }
.countdown { display: flex; flex-direction: column; gap: 2px; padding: 12px 16px; border-radius: var(--mt-radius-sm); background: var(--mt-warn-bg); color: var(--mt-warn-ink); font-size: var(--mt-fs-sm); }
.block { display: flex; flex-direction: column; gap: 4px; }
.event { font-size: var(--mt-fs-sm); }
.actions { display: flex; gap: 10px; flex-wrap: wrap; }
.form { display: flex; flex-direction: column; gap: 12px; }
</style>
