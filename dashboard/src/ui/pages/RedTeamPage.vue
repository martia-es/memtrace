<script setup lang="ts">
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import Card from "../components/Card.vue";
import DataTable from "../components/DataTable.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import KpiCard from "../components/KpiCard.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import { useAssistantApi } from "../composables/useAssistantApi";
import { useAsync } from "../composables/useAsync";
import { DEFAULT_PERIOD, asrTone, humanize, latestEvaluatedRun, worstCategory } from "@/domain/agent-security";
import { formatCount, formatDateTime, formatPercent, shortRevision } from "@/domain/format";
import { t } from "../i18n";

/**
 * Red team del agente (ADR-103), de solo lectura: cómo resistieron los runs de ataques (los datasets `redteam/…`). Es una
 * evaluación más, por eso vive en Evaluations; las detecciones en producción están en Security monitor (Watch). Usa el mismo
 * endpoint que el monitor; los runs no dependen del periodo.
 */
const route = useRoute();
const api = useAssistantApi();

const experimentId = computed(() => route.params.experimentId as string);
const posture = useAsync((signal) => api.getSecurity(experimentId.value, DEFAULT_PERIOD, signal));
watch(experimentId, () => void posture.run(), { immediate: true });

const data = computed(() => posture.data.value);
const latest = computed(() => (data.value ? latestEvaluatedRun(data.value) : null));
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.redTeam') }]" :title="t('nav.redTeam')" />

    <ErrorBanner v-if="posture.error.value" :error="posture.error.value" @retry="posture.run()" />
    <LoadingState v-else-if="!data" size="lg" />

    <template v-else>
      <section class="kpis">
        <KpiCard
          :label="t('securityPage.kpi_asr')"
          :value="latest && latest.asr !== null ? formatPercent(latest.asr) : '–'"
          :hint="latest ? t('securityPage.kpi_asr_hint', { run: latest.name }) : t('securityPage.kpi_asr_none')"
          :tone="latest ? ({ ok: 'positive', warn: 'warning', error: 'negative', neutral: 'default' } as const)[asrTone(latest.asr)] : 'default'"
          data-testid="kpi-asr"
        />
      </section>

      <Card gap="md" data-testid="redteam-card">
        <div class="head">
          <h2>{{ t("securityPage.redteam_title") }}</h2>
          <p class="muted">{{ t("securityPage.redteam_help") }}</p>
        </div>
        <EmptyState v-if="data.redteam.runs.length === 0" icon="gpp_maybe" :title="t('securityPage.redteam_empty_title')" data-testid="redteam-empty">{{ t("securityPage.redteam_empty_body") }}</EmptyState>
        <DataTable v-else bare data-testid="redteam-runs">
          <thead>
            <tr>
              <th>{{ t("securityPage.col_run") }}</th><th>{{ t("securityPage.col_date") }}</th><th>{{ t("securityPage.col_commit") }}</th>
              <th class="num">{{ t("securityPage.col_items") }}</th><th class="num">{{ t("securityPage.col_succeeded") }}</th><th class="num">{{ t("securityPage.col_asr") }}</th><th>{{ t("securityPage.col_categories") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="run in data.redteam.runs" :key="run.runId" :data-testid="`run-${run.runId}`">
              <td class="strong">
                <router-link :to="{ name: 'dataset-run', params: { experimentId, datasetId: run.datasetId, runId: run.runId } }" :data-testid="`run-link-${run.runId}`">{{ run.name }}</router-link>
                <div v-if="run.errored > 0" class="muted small">{{ t("securityPage.errored", { count: run.errored }) }}</div>
              </td>
              <td class="muted">{{ formatDateTime(run.createdAt) }}</td>
              <td class="mono">{{ shortRevision(run.revision) }}</td>
              <td class="num">{{ formatCount(run.items) }}</td>
              <td class="num">{{ formatCount(run.attacksSucceeded) }}</td>
              <td class="num"><Pill :tone="asrTone(run.asr)" :data-testid="`asr-${run.runId}`">{{ run.asr === null ? "–" : formatPercent(run.asr) }}</Pill></td>
              <td>
                <span v-if="!worstCategory(run)" class="muted">{{ t("securityPage.none_succeeded") }}</span>
                <span v-else class="chips">
                  <Pill v-for="c in run.byCategory" :key="c.category" :tone="asrTone(c.asr)" outline :data-testid="`cat-${run.runId}-${c.category}`">{{ humanize(c.category) }} {{ c.asr === null ? "–" : formatPercent(c.asr) }}</Pill>
                </span>
              </td>
            </tr>
          </tbody>
        </DataTable>
      </Card>

      <router-link :to="{ name: 'security', params: { experimentId } }" class="cross-link" data-testid="link-monitor">{{ t("redTeamPage.link_monitor") }}</router-link>
    </template>
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 14px; padding: 16px 24px 24px; background: var(--mt-bg); }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
h2 { margin: 0; font-size: 15px; font-weight: 700; color: var(--mt-ink); }
.head { display: flex; flex-direction: column; gap: 4px; }
.head p { margin: 0; font-size: 13px; }
.muted { color: var(--mt-muted); }
.small { font-size: 12px; font-weight: 400; }
.mono { font-family: var(--mt-mono); font-size: 12px; }
.chips { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.cross-link { align-self: flex-start; font-size: 13px; color: var(--mt-accent, var(--mt-ink)); }
</style>
