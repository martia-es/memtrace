<script setup lang="ts">
/** Pestaña «En uso» de Model pricing: cuánto cuesta cada modelo del agente y dónde podría pagar menos (ADR-025). */
import { computed, ref } from "vue";
import type { ModelUsageItemDto, ModelUsageResponse } from "@contract";
import { formatCostUsd, formatPricePerMillion } from "@/domain/format";
import { t } from "../i18n";
import Button from "./Button.vue";
import Card from "./Card.vue";
import DataTable from "./DataTable.vue";
import EmptyState from "./EmptyState.vue";
import KpiCard from "./KpiCard.vue";
import Modal from "./Modal.vue";

const props = defineProps<{ usage: ModelUsageResponse | null; experimentId: string; experimentName: string; canDecide: boolean }>();
defineEmits<{ confirm: [modelKey: string] }>();

const models = computed(() => props.usage?.models ?? []);
const totals = computed(() => props.usage?.totals ?? { costUsd: 0, savingUsd: 0, withoutScore: 0 });
const share = (m: ModelUsageItemDto) => (totals.value.costUsd > 0 ? Math.round(((m.costUsd ?? 0) / totals.value.costUsd) * 100) : 0);
/** el modelo que más pesa en el gasto se destaca */
const isTop = (m: ModelUsageItemDto) => m === models.value[0] && share(m) > 0;

const elos = computed(() => models.value.flatMap((m) => (m.elo === null ? [] : [m.elo])));
/** con margen por debajo: la barra más baja no debe parecer «sin dato» */
const eloWidth = (elo: number) => {
  const lo = Math.min(...elos.value) - 40;
  return `${Math.round(((elo - lo) / Math.max(1, Math.max(...elos.value) - lo)) * 100)}%`;
};

const percent = (m: ModelUsageItemDto) => `−${Math.round((1 - m.alternative!.costUsd / m.costUsd!) * 100)}%`;
const prices = (input: number | null, output: number | null) => (input === null || output === null ? "—" : `${formatPricePerMillion(input)} / ${formatPricePerMillion(output)}`);

const compared = ref<ModelUsageItemDto | null>(null);
const comparison = computed(() => {
  const m = compared.value;
  if (!m?.alternative) return [];
  const a = m.alternative;
  return [
    { label: t("modelUsage.provider"), current: m.provider ?? "—", other: a.provider },
    { label: t("modelUsage.input"), current: formatPricePerMillion(m.inputPricePerToken!), other: formatPricePerMillion(a.inputPricePerToken) },
    { label: t("modelUsage.output"), current: formatPricePerMillion(m.outputPricePerToken!), other: formatPricePerMillion(a.outputPricePerToken) },
    { label: t("modelUsage.quality"), current: String(m.elo), other: String(a.elo) },
    { label: t("modelUsage.cost"), current: formatCostUsd(m.costUsd!)!, other: formatCostUsd(a.costUsd)! },
  ];
});
</script>

<template>
  <EmptyState v-if="models.length === 0" icon="toll" :title="t('modelUsage.empty')">{{ t("modelUsage.empty_hint", { name: experimentName }) }}</EmptyState>
  <template v-else>
    <div class="kpis">
      <KpiCard :label="t('modelUsage.spend')" :value="formatCostUsd(totals.costUsd)!" :hint="t('modelUsage.spend_hint')" />
      <KpiCard :label="t('modelUsage.saving')" :value="formatCostUsd(totals.savingUsd)!" :hint="t('modelUsage.saving_hint')" :tone="totals.savingUsd > 0 ? 'positive' : 'default'" />
      <KpiCard :label="t('modelUsage.without_score')" :value="String(totals.withoutScore)" :hint="t('modelUsage.without_score_hint')" />
    </div>

    <Card padding="none" block class="usage-card">
      <DataTable bare data-testid="model-usage">
        <thead>
          <tr>
            <th>{{ t("modelUsage.model") }}</th>
            <th>{{ t("modelUsage.spend_column") }}</th>
            <th>{{ t("modelUsage.price") }}</th>
            <th>{{ t("modelUsage.quality") }}</th>
            <th class="num">{{ t("modelUsage.cheaper") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in models" :key="m.model" :data-testid="`usage-row-${m.model}`">
            <td>
              <strong class="mono">{{ m.model }}</strong>
              <div class="sub">{{ m.provider ?? "—" }}</div>
            </td>
            <td>
              <div class="spend">
                <strong class="mono amount">{{ m.costUsd === null ? "—" : formatCostUsd(m.costUsd)! }}</strong>
                <span class="bar"><span class="fill" :class="{ top: isTop(m) }" :style="{ width: `${share(m)}%` }" /></span>
                <span class="sub">{{ share(m) }}%</span>
              </div>
            </td>
            <td class="mono">{{ prices(m.inputPricePerToken, m.outputPricePerToken) }}</td>
            <td>
              <template v-if="m.elo !== null">
                <strong>{{ m.elo }}</strong>
                <span class="bar quality"><span class="fill" :style="{ width: eloWidth(m.elo) }" /></span>
              </template>
              <span v-else class="sub">—</span>
            </td>
            <td>
              <div class="action">
                <template v-if="m.alternative">
                  <span class="saving"><strong>{{ t("modelUsage.with", { pct: percent(m) }) }}</strong> <span class="mono">{{ m.alternative.modelId }}</span></span>
                  <Button size="sm" variant="primary" :data-testid="`compare-${m.model}`" @click="compared = m">{{ t("modelUsage.compare") }}</Button>
                </template>
                <Button v-else-if="m.state === 'candidate' && canDecide" size="sm" :data-testid="`usage-confirm-${m.model}`" @click="$emit('confirm', m.modelKey)">{{ t("modelPricingPage.confirm_match") }}</Button>
                <span v-else-if="m.costUsd === null" class="sub">{{ t("modelUsage.no_price") }}</span>
                <span v-else-if="m.elo === null" class="sub">{{ t("modelUsage.no_score") }}</span>
                <span v-else class="good">✓ {{ t("modelUsage.good_price") }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </DataTable>
    </Card>
    <p class="sub">{{ t("modelUsage.note") }}</p>

    <Modal v-if="compared?.alternative" :title="t('modelUsage.compare_title', { current: compared.model, other: compared.alternative.modelId })" medium @close="compared = null">
      <DataTable>
        <thead>
          <tr>
            <th />
            <th>{{ t("modelUsage.current") }} · {{ compared.model }}</th>
            <th>{{ t("modelUsage.alternative") }} · {{ compared.alternative.modelId }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in comparison" :key="row.label">
            <td class="sub">{{ row.label }}</td>
            <td class="mono">{{ row.current }}</td>
            <td class="mono">{{ row.other }}</td>
          </tr>
        </tbody>
      </DataTable>
      <template #footer>
        <Button variant="primary" :to="{ name: 'datasets', params: { experimentId } }">{{ t("modelUsage.try_evaluations") }}</Button>
      </template>
    </Modal>
  </template>
</template>

<style scoped>
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
.usage-card { overflow-x: auto; flex: none; }
.sub { margin: 0; color: var(--mt-muted); font-size: var(--mt-fs-sm); }
.spend { display: flex; align-items: center; gap: 10px; }
.amount { min-width: 56px; }
.bar { display: block; width: 130px; height: 8px; border-radius: 4px; background: var(--mt-soft); overflow: hidden; }
.bar.quality { width: 110px; margin-top: 5px; }
.fill { display: block; height: 100%; background: var(--mt-brand); }
.fill.top { background: var(--mt-highlight); }
.action { display: flex; justify-content: flex-end; align-items: center; gap: 10px; }
.saving { padding: 5px 10px; border-radius: var(--mt-radius-xs); background: var(--mt-ok-bg); color: var(--mt-ok-ink); }
.good { color: var(--mt-ok-ink); font-weight: 700; }
</style>
