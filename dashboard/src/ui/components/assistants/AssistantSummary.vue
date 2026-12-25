<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { AssistantCardDto, DeployRunDto } from "@contract";
import { DEFAULT_PERIOD, SUMMARY_PERIODS, buildAgentSummary, periodRange, type AgentSummary, type SummaryCardId, type SummaryPeriod, type SummaryTone } from "@/domain/agent-summary";
import { formatRelativeTime } from "@/domain/format";
import { useAsync } from "../../composables/useAsync";
import { useAssistantApi } from "../../composables/useAssistantApi";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { useTraceApi } from "../../composables/useTraceApi";
import { t } from "../../i18n";
import Card from "../Card.vue";
import FailureFunnel from "./FailureFunnel.vue";
import LoadingState from "../LoadingState.vue";
import Button from "../Button.vue";
import SideDrawer from "../SideDrawer.vue";
import SegmentedControl from "../SegmentedControl.vue";
import EmptyState from "../EmptyState.vue";

/**
 * Resumen de un agente (ficha del asistente): fiabilidad, coste, calidad y seguridad de un vistazo y, junto al contenido del
 * slot, el embudo de fallos. Qué cambió y por qué fallan las ejecuciones se abren en un panel lateral. Todo habla del mismo periodo (por defecto, este mes) y se compara con el anterior. Cada parte se
 * carga por separado y se omite si falla o si la persona no tiene permiso para verla.
 */
const props = defineProps<{ card: AssistantCardDto; experimentId: string }>();
/** la tarjeta de avisos de la página necesita las alertas y el estado del periodo */
const emit = defineEmits<{ loaded: [AgentSummary] }>();

const route = useRoute();
const router = useRouter();
const nowMs = ref(Date.now());

// el periodo viaja en el enlace (`?period=`) para poder compartir la vista
const period = computed<SummaryPeriod>(() => {
  const q = route.query.period;
  return SUMMARY_PERIODS.includes(q as SummaryPeriod) ? (q as SummaryPeriod) : DEFAULT_PERIOD;
});
const periodOptions = computed(() => SUMMARY_PERIODS.map((p) => ({ value: p, label: t(`agentSummary.period_${p}`) })));
function setPeriod(value: unknown) {
  void router.replace({ query: { ...route.query, period: value === DEFAULT_PERIOD ? undefined : String(value) } });
}

const assistantApi = useAssistantApi();
const identityApi = useIdentityApi();
const traceApi = useTraceApi();

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

const summary = useAsync(async (signal) => {
  const id = props.experimentId;
  const scoped = traceApi.forExperiment(id);
  const range = periodRange(period.value);
  const current = { from: range.from.toISOString(), to: range.to.toISOString() };
  const before = { from: range.previousFrom.toISOString(), to: range.previousTo.toISOString() };
  const deployments = props.card.deployments;
  const [overview, previousOverview, alerts, security, securityTwice, errors, runs, ...deploys] = await Promise.allSettled([
    traceApi.getOverviewForExperiment(id, current, signal),
    traceApi.getOverviewForExperiment(id, before, signal),
    identityApi.getAlerts(id, signal),
    assistantApi.getSecurity(id, range.days, signal),
    // the daily series of twice the days holds the span before as its first half
    assistantApi.getSecurity(id, range.days * 2, signal),
    scoped.getErrorOverview(current, signal),
    scoped.listRuns(signal),
    ...deployments.map((d) => assistantApi.listDeploys(id, d.id, signal)),
  ]);
  nowMs.value = Date.now();
  const twice = ok(securityTwice);
  return buildAgentSummary({
    period: range,
    overview: ok(overview),
    previousOverview: ok(previousOverview),
    alerts: ok(alerts),
    security: ok(security),
    previousSecurityEvents: twice ? twice.events.daily.slice(0, Math.max(0, twice.events.daily.length - range.days)).reduce((sum, d) => sum + d.count, 0) : null,
    errors: ok(errors),
    runs: ok(runs)?.items ?? null,
    deploys: (deploys as PromiseSettledResult<DeployRunDto[]>[]).flatMap((d) => (d.status === "fulfilled" ? d.value : [])),
    environmentOf: Object.fromEntries(deployments.map((d) => [d.id, d.environment.label])),
  });
});
// aparte del resumen: es una consulta más lenta y no debe retrasarlo
const funnel = useAsync((signal) => {
  const range = periodRange(period.value);
  return assistantApi.getFailureFunnel(props.experimentId, { from: range.from.toISOString(), to: range.to.toISOString() }, signal);
});
watch(
  period,
  () => {
    void summary.run();
    void funnel.run();
  },
  { immediate: true },
);

const data = computed(() => summary.data.value);
watch(data, (v) => v && emit("loaded", v), { immediate: true });
const empty = computed(() => data.value !== null && data.value.cards.length === 0);

const activityOpen = ref(false);
defineExpose({ openActivity: () => (activityOpen.value = true) });

const LINK: Record<SummaryCardId, string> = { reliability: "conversations", cost: "alerts", quality: "runs", security: "security" };
const ICON: Record<SummaryCardId, string> = { reliability: "check", cost: "payments", quality: "star_outline", security: "shield" };
const TONE_CLASS: Record<SummaryTone, string> = { ok: "t-ok", warn: "t-warn", error: "t-error", neutral: "t-neutral" };
</script>

<template>
  <section class="summary" data-testid="agent-summary" :aria-label="t('agentSummary.title')">
    <template v-if="!empty">
      <div class="bar-top">
        <h2>{{ t("agentSummary.title") }}</h2>
        <span class="note muted">{{ t(period === "month" ? "agentSummary.compare_note_month" : "agentSummary.compare_note_rolling") }}</span>
        <SegmentedControl size="sm" :aria-label="t('agentSummary.period_label')" :options="periodOptions" :model-value="period" data-testid="summary-period" @update:model-value="setPeriod" />
      </div>
      <LoadingState v-if="!data" size="md" />
      <div v-else class="cards">
        <Card v-for="c in data.cards" :key="c.id" as="router-link" :to="{ name: LINK[c.id], params: { experimentId } }" class="kpi" :class="`k-${c.id}`" :data-testid="`summary-card-${c.id}`">
          <span class="kpi-label"><span class="kpi-icon" aria-hidden="true"><q-icon :name="ICON[c.id]" size="18px" /></span>{{ c.label }}</span>
          <span class="kpi-value" :class="TONE_CLASS[c.tone]">{{ c.value }}</span>
          <span v-if="c.progress !== null" class="bar" aria-hidden="true"><span class="fill" :class="TONE_CLASS[c.tone]" :style="{ width: `${c.progress}%` }" /></span>
          <span class="kpi-sub">{{ c.sub }}</span>
          <span v-if="c.delta" class="kpi-delta" :class="TONE_CLASS[c.delta.tone]" :data-testid="`summary-delta-${c.id}`">{{ c.delta.text }}</span>
        </Card>
      </div>
    </template>

    <div class="columns">
      <slot />
      <FailureFunnel v-if="funnel.data.value" class="side" :funnel="funnel.data.value" :experiment-id="experimentId" :now-ms="nowMs">
        <Button variant="link" class="activity" data-testid="open-activity" @click="activityOpen = true">{{ t("agentSummary.activity") }} →</Button>
      </FailureFunnel>
      <Card v-else class="side"><Button variant="link" class="activity" data-testid="open-activity" @click="activityOpen = true">{{ t("agentSummary.activity") }} →</Button></Card>
    </div>

    <SideDrawer v-if="activityOpen" :title="t('agentSummary.activity')" @close="activityOpen = false">
      <LoadingState v-if="!data" size="md" />
      <div v-else class="drawer">
        <Card as="section" class="panel" data-testid="summary-causes">
          <header class="panel-head">
            <h3>{{ t("agentSummary.causes_title") }}</h3>
            <router-link :to="{ name: 'overview', params: { experimentId } }" class="link">{{ t("agentSummary.all_errors") }} →</router-link>
          </header>
          <p v-if="data.causes.length === 0" class="muted">{{ t("agentSummary.causes_empty") }}</p>
          <ul v-else class="causes">
            <li v-for="c in data.causes" :key="c.id">
              <span class="cause-line"><b>{{ c.title }}</b><small class="muted">{{ t("agentSummary.cause_count", { count: c.occurrences, share: c.share }) }} · {{ t(`agentSummary.trend_${c.trend}`) }}</small></span>
              <span class="bar"><span class="fill t-error" :style="{ width: `${c.share}%` }"></span></span>
            </li>
          </ul>
        </Card>
        <Card as="section" class="panel" data-testid="summary-events">
          <header class="panel-head"><h3>{{ t("agentSummary.events_title") }}</h3></header>
          <EmptyState v-if="data.events.length === 0" variant="compact" icon="history">{{ t("agentSummary.events_empty") }}</EmptyState>
          <ol v-else class="events">
            <li v-for="e in data.events" :key="e.id" class="event">
              <span class="when">{{ formatRelativeTime(e.at, nowMs) }}</span>
              <span class="dot" :class="TONE_CLASS[e.tone]" aria-hidden="true"></span>
              <span class="what"><b>{{ e.title }}</b><small v-if="e.text">{{ e.text }}</small></span>
            </li>
          </ol>
        </Card>
      </div>
    </SideDrawer>
  </section>
</template>

<style scoped>
.summary { display: flex; flex-direction: column; gap: 16px; }
.bar-top { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.bar-top h2 { margin: 0; font-size: var(--mt-fs-lg); font-weight: 800; }
.note { flex: 1; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(max(180px, 22%), 1fr)); gap: 16px; }
.kpi { gap: 8px; text-decoration: none; color: inherit; }
.kpi:hover { border-color: var(--mt-accent); }
.kpi-label { display: flex; align-items: center; gap: 10px; font-size: var(--mt-fs-md); font-weight: 700; color: var(--mt-muted); }
.kpi-icon { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: 50%; }
.k-reliability .kpi-icon { background: var(--mt-ok-bg); color: var(--mt-ok-ink); }
.k-cost .kpi-icon { background: var(--mt-accent-soft); color: var(--mt-accent-text); }
.k-quality .kpi-icon { background: var(--mt-warn-bg); color: var(--mt-warn-ink); }
.k-security .kpi-icon { background: var(--mt-highlight-soft); color: var(--mt-highlight-ink); }
.kpi-value { font-size: var(--mt-fs-kpi); font-weight: 800; letter-spacing: -0.02em; line-height: 1.15; }
.kpi-value.t-error { color: var(--mt-err-ink); }
.kpi-value.t-warn { color: var(--mt-warn-ink); }
.kpi-delta { font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-muted); }
.kpi-delta.t-ok { color: var(--mt-ok-ink); }
.kpi-delta.t-error { color: var(--mt-err-ink); }
.kpi-sub { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.bar { display: block; height: 6px; border-radius: 3px; background: var(--mt-line-2); }
.fill { display: block; height: 100%; border-radius: 3px; background: var(--mt-brand); }
.fill.t-ok { background: var(--mt-ok); }
.fill.t-warn { background: var(--mt-warn); }
.fill.t-error { background: var(--mt-err); }
.columns { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start; gap: 16px; }
.columns .activity { align-self: flex-start; }
.drawer { display: flex; flex-direction: column; gap: 14px; }
.panel { gap: 10px; }
.panel-head { display: flex; align-items: center; gap: 10px; }
.panel-head h3 { margin: 0; flex: 1; font-size: var(--mt-fs-md); font-weight: 800; }
.muted { margin: 0; color: var(--mt-muted); font-size: var(--mt-fs-sm); }
.link { font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-accent-text); text-decoration: none; }
.link:hover { text-decoration: underline; }
.events, .causes { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.event { display: flex; align-items: flex-start; gap: 10px; font-size: var(--mt-fs-md); }
.when { width: 72px; flex: none; font-size: var(--mt-fs-sm); color: var(--mt-muted); padding-top: 2px; }
.dot { width: 8px; height: 8px; flex: none; margin-top: 5px; border-radius: 50%; background: var(--mt-faint); }
.dot.t-ok { background: var(--mt-ok); }
.dot.t-error { background: var(--mt-err); }
.dot.t-warn { background: var(--mt-warn); }
.what { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.what small { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.cause-line { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 5px; font-size: var(--mt-fs-md); }
@media (max-width: 1099px) {
  .cards { grid-template-columns: repeat(auto-fit, minmax(max(200px, 40%), 1fr)); }
}
@media (max-width: 899px) {
  .columns { grid-template-columns: minmax(0, 1fr); }
}
</style>
