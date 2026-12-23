<script setup lang="ts">
import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useQuasar } from "quasar";
import Card from "../components/Card.vue";
import DataTable from "../components/DataTable.vue";
import EChart from "../components/EChart.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import KpiCard from "../components/KpiCard.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import SegmentedControl from "../components/SegmentedControl.vue";
import { useAssistantApi } from "../composables/useAssistantApi";
import { useAsync } from "../composables/useAsync";
import { dailyEventsOption } from "../security-chart-option";
import { SECURITY_PERIODS, humanize, parsePeriod } from "@/domain/agent-security";
import { formatCount } from "@/domain/format";
import { t } from "../i18n";

/**
 * Monitor de seguridad del agente (ADR-103), de solo lectura: las detecciones que registran los detectores del SDK en
 * producción. Los runs de red team viven en Evaluations (RedTeamPage). Nunca muestra el texto detectado (el SDK no lo guarda).
 * Sin detectores explica cómo empezar en lugar de enseñar ceros.
 */
const route = useRoute();
const router = useRouter();
const $q = useQuasar();
const api = useAssistantApi();

const experimentId = computed(() => route.params.experimentId as string);
const days = computed(() => parsePeriod(route.query.days));
const periods = SECURITY_PERIODS.map((d) => ({ value: d, get label() { return t("securityPage.days", { days: d }); }, testid: `period-${d}` }));
function setPeriod(value: unknown) {
  void router.replace({ query: { ...route.query, days: String(parsePeriod(value)) } });
}

const posture = useAsync((signal) => api.getSecurity(experimentId.value, days.value, signal));
watch([experimentId, days], () => void posture.run(), { immediate: true });

const data = computed(() => posture.data.value);
const chartOption = computed(() => (data.value ? dailyEventsOption(data.value.events.daily, $q.dark.isActive) : {}));
const actionTone = (action: string) => (action === "blocked" ? "error" : action === "warned" ? "warn" : "neutral");
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.security') }]" :title="t('nav.security')">
      <SegmentedControl :options="periods" :model-value="days" size="sm" :aria-label="t('securityPage.period')" @update:model-value="setPeriod" />
    </PageHeader>

    <ErrorBanner v-if="posture.error.value" :error="posture.error.value" @retry="posture.run()" />
    <LoadingState v-else-if="!data" size="lg" />

    <template v-else>
      <section class="kpis">
        <KpiCard :label="t('securityPage.kpi_events')" :value="formatCount(data.events.total)" :hint="t('securityPage.kpi_events_hint', { days })" data-testid="kpi-events" />
        <KpiCard :label="t('securityPage.kpi_blocked')" :value="formatCount(data.events.blocked)" :hint="t('securityPage.kpi_blocked_hint')" :tone="data.events.blocked > 0 ? 'warning' : 'default'" data-testid="kpi-blocked" />
      </section>

      <Card gap="md" data-testid="events-card">
        <h2>{{ t("securityPage.events_title") }}</h2>
        <EmptyState v-if="data.events.total === 0" icon="shield" :title="t('securityPage.events_empty_title')" data-testid="events-empty">{{ t("securityPage.events_empty_body") }}</EmptyState>
        <template v-else>
          <EChart :option="chartOption" :label="t('securityPage.events_title')" height="220px" />
          <div class="actions" data-testid="by-action">
            <span class="muted">{{ t("securityPage.by_action") }}</span>
            <Pill v-for="a in data.events.byAction" :key="a.action" :tone="actionTone(a.action)">{{ humanize(a.action) }} · {{ formatCount(a.count) }}</Pill>
          </div>
          <div class="tables">
            <div>
              <h3>{{ t("securityPage.by_detector") }}</h3>
              <DataTable density="sm" data-testid="by-detector">
                <thead><tr><th>{{ t("securityPage.col_detector") }}</th><th class="num">{{ t("securityPage.col_count") }}</th></tr></thead>
                <tbody>
                  <tr v-for="d in data.events.byDetector" :key="d.detector" :data-testid="`detector-${d.detector}`"><td>{{ humanize(d.detector) }}</td><td class="num">{{ formatCount(d.count) }}</td></tr>
                </tbody>
              </DataTable>
            </div>
            <div>
              <h3>{{ t("securityPage.by_category") }}</h3>
              <DataTable density="sm" data-testid="by-category">
                <thead><tr><th>{{ t("securityPage.col_category") }}</th><th class="num">{{ t("securityPage.col_count") }}</th></tr></thead>
                <tbody>
                  <tr v-for="c in data.events.byCategory" :key="c.category" :data-testid="`category-${c.category}`"><td>{{ humanize(c.category) }}</td><td class="num">{{ formatCount(c.count) }}</td></tr>
                </tbody>
              </DataTable>
            </div>
          </div>
        </template>
      </Card>

      <router-link :to="{ name: 'runs', params: { experimentId }, query: { kind: 'redteam' } }" class="cross-link" data-testid="link-redteam">{{ t("securityPage.link_redteam") }}</router-link>
    </template>
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 14px; padding: 16px 24px 24px; background: var(--mt-bg); }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
h2 { margin: 0; font-size: var(--mt-fs-read); font-weight: 700; color: var(--mt-ink); }
h3 { margin: 0 0 8px; font-size: var(--mt-fs-sm); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--mt-muted); }
.cross-link { align-self: flex-start; font-size: var(--mt-fs-md); color: var(--mt-accent, var(--mt-ink)); }
.muted { color: var(--mt-muted); }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: var(--mt-fs-md); }
.tables { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px; }
</style>
