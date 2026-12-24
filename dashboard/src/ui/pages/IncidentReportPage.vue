<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { IncidentDetailDto } from "@contract";
import { describeApiError } from "@/application/describe-api-error";
import Button from "../components/Button.vue";
import LoadingState from "../components/LoadingState.vue";
import { useIdentityApi } from "../composables/useIdentityApi";
import { t } from "../i18n";
import { severityLabel, shortDate, statusLabel } from "../incident-format";

/** Informe imprimible de un incidente (ADR-112): se guarda como PDF desde el navegador; nada se envía a la autoridad. */
const props = defineProps<{ organizationId: string; incidentId: string }>();
const api = useIdentityApi();
const detail = ref<IncidentDetailDto | null>(null);
const error = ref<string | null>(null);
const print = () => window.print();
const when = (iso: string) => new Date(iso).toLocaleString();

onMounted(async () => {
  try {
    detail.value = await api.getIncident(props.organizationId, props.incidentId);
  } catch (e) {
    error.value = describeApiError(e as Error);
  }
});
</script>

<template>
  <main class="report">
    <p v-if="error" role="alert">{{ error }}</p>
    <LoadingState v-else-if="!detail" size="md" />
    <template v-else>
      <Button variant="primary" class="print" data-testid="print" @click="print">{{ t("incidents.print") }}</Button>
      <h1>{{ t("incidents.report_title") }}</h1>
      <h2>{{ detail.incident.title }}</h2>
      <dl>
        <dt>{{ t("incidents.agent") }}</dt>
        <dd>{{ detail.incident.experimentName }}<template v-if="detail.incident.riskLevel === 'high'"> · {{ t("incidents.high_risk") }}</template></dd>
        <dt>{{ t("incidents.severity") }}</dt>
        <dd>{{ severityLabel(detail.incident.severity) }}</dd>
        <dt>{{ t("incidents.status") }}</dt>
        <dd>{{ statusLabel(detail.incident.status) }}</dd>
        <dt>{{ t("incidents.owner") }}</dt>
        <dd>{{ detail.incident.ownerName ?? t("incidents.unassigned") }}</dd>
        <dt>{{ t("incidents.aware") }}</dt>
        <dd>{{ when(detail.incident.awareAt) }}</dd>
        <dt>{{ t("incidents.next_deadline") }}</dt>
        <dd>{{ shortDate(detail.incident.dueAt) }}</dd>
        <dt>{{ t("incidents.notified_on") }}</dt>
        <dd>{{ detail.incident.notifiedAt ? when(detail.incident.notifiedAt) : t("incidents.not_notified") }}</dd>
      </dl>
      <h3>{{ t("incidents.what_happened") }}</h3>
      <p class="text">{{ detail.incident.description || "—" }}</p>
      <h3>{{ t("incidents.evidence") }}</h3>
      <ul>
        <li v-if="detail.incident.alertName">{{ t("incidents.alert", { name: detail.incident.alertName }) }}</li>
        <li v-for="id in detail.incident.traceIds" :key="id">{{ t("incidents.trace", { id }) }}</li>
        <li v-if="!detail.incident.alertName && !detail.incident.traceIds.length">{{ t("incidents.no_evidence") }}</li>
      </ul>
      <h3>{{ t("incidents.history") }}</h3>
      <ul>
        <li v-for="(e, n) in detail.events" :key="n">{{ when(e.at) }} · {{ e.actor }} · {{ e.kind }}<template v-if="e.detail">: {{ e.detail }}</template></li>
      </ul>
    </template>
  </main>
</template>

<style scoped>
.report { max-width: 760px; margin: 0 auto; padding: 32px 24px; line-height: 1.5; }
.print { float: right; }
dl { display: grid; grid-template-columns: 180px 1fr; gap: 4px 16px; }
dt { color: var(--mt-muted); }
dd { margin: 0; font-weight: 700; }
.text { white-space: pre-wrap; }
@media print { .print { display: none; } .report { padding: 0; } }
</style>
