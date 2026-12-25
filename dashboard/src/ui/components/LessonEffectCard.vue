<script setup lang="ts">
import type { LessonEffectDto } from "@contract";
import { useQuasar } from "quasar";
import { computed } from "vue";
import { formatDateTime, formatPercent } from "@/domain/format";
import { failureRate } from "@/domain/lesson-effect";
import { t } from "../i18n";
import { chartColors } from "../chart-theme";
import Card from "./Card.vue";
import EChart from "./EChart.vue";
import LessonEffectPill from "./LessonEffectPill.vue";

const props = defineProps<{ effect: LessonEffectDto }>();
const $q = useQuasar();
const percent = (rate: number) => Math.round(rate * 1000) / 10;
const option = computed(() => {
  const c = chartColors($q.dark.isActive);
  const start = props.effect.activatedAt.slice(0, 10);
  return {
    grid: { left: 40, right: 16, top: 16, bottom: 28 },
    tooltip: { trigger: "axis", valueFormatter: (v: number) => `${v} %` },
    xAxis: { type: "category", data: props.effect.daily.map((d) => d.day.slice(5)) },
    yAxis: { type: "value", axisLabel: { formatter: "{value} %" } },
    series: [
      {
        type: "bar",
        data: props.effect.daily.map((d) => ({
          value: percent(failureRate(d)),
          itemStyle: { color: d.day < start ? c.muted : props.effect.status === "working" ? c.ok : c.warn },
        })),
        markLine: props.effect.targetRate === null ? undefined : {
          symbol: "none",
          label: { formatter: t("learning.effect.target", { rate: formatPercent(props.effect.targetRate) }), position: "insideEndTop" },
          data: [{ yAxis: percent(props.effect.targetRate) }],
        },
      },
    ],
  };
});
</script>

<template>
  <Card padding="lg" gap="md" data-testid="lesson-effect">
    <div class="line">
      <h3>{{ t('learning.effect.title') }} · {{ effect.environment }}</h3>
      <LessonEffectPill :status="effect.status" />
    </div>
    <p v-if="effect.status === 'unmeasured'" class="muted">{{ t('learning.effect.noCause') }}</p>
    <template v-else>
      <div class="line figures">
        <div><strong>{{ formatPercent(failureRate(effect.before!)) }}</strong><p class="muted">{{ t('learning.effect.failedBefore') }}</p></div>
        <div><strong>{{ effect.after.total === 0 ? '—' : formatPercent(failureRate(effect.after)) }}</strong><p class="muted">{{ t('learning.effect.failedAfter') }}</p></div>
      </div>
      <EChart v-if="effect.daily.length > 0" :option="option" height="220px" :label="t('learning.effect.chart')" />
      <p class="muted">
        {{ effect.status === 'measuring'
          ? t('learning.effect.progress', { count: effect.after.total, min: effect.minSample })
          : t('learning.effect.sample', { count: effect.after.total, date: formatDateTime(effect.activatedAt) }) }}
      </p>
    </template>
  </Card>
</template>

<style scoped>
p, h3 { margin: 0; }
h3 { font-size: var(--mt-fs-lg); }
.muted { color: var(--mt-muted); }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.figures { gap: 48px; }
.figures strong { color: var(--mt-ink); font-size: var(--mt-fs-xl); font-weight: 800; }
</style>
