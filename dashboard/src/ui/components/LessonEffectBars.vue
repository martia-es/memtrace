<script setup lang="ts">
import type { LessonEffectDto } from "@contract";
import { computed } from "vue";
import { formatPercent } from "@/domain/format";
import { failureRate } from "@/domain/lesson-effect";
import { t } from "../i18n";

/** Antes y ahora de una regla en una línea cada uno; sin muestra suficiente dice cuánto falta. */
const props = defineProps<{ effect: LessonEffectDto }>();
const rows = computed(() => {
  const before = failureRate(props.effect.before ?? { total: 0, failed: 0 });
  const after = failureRate(props.effect.after);
  const max = Math.max(before, after, 0.01);
  return [
    { key: "before", label: t("learning.effect.before"), rate: before, width: (before / max) * 100 },
    { key: "after", label: t("learning.effect.after"), rate: after, width: (after / max) * 100 },
  ];
});
</script>

<template>
  <p v-if="effect.status === 'unmeasured'" class="muted">{{ t('learning.effect.noCause') }}</p>
  <p v-else-if="effect.status === 'measuring'" class="muted">{{ t('learning.effect.progress', { count: effect.after.total, min: effect.minSample }) }}</p>
  <div v-else class="bars">
    <div v-for="row in rows" :key="row.key" class="bar">
      <span class="muted name">{{ row.label }}</span>
      <span class="track"><span class="fill" :class="[row.key, effect.status]" :style="{ width: `${row.width}%` }" /></span>
      <strong>{{ formatPercent(row.rate) }}</strong>
    </div>
  </div>
</template>

<style scoped>
.muted { margin: 0; color: var(--mt-muted); }
.bars { display: flex; flex-direction: column; gap: 5px; width: 260px; }
.bar { display: flex; align-items: center; gap: 8px; }
.name { width: 48px; }
.track { flex: 1; height: 8px; }
.fill { display: block; height: 100%; border-radius: 4px; }
.before { background: var(--mt-muted); opacity: 0.45; }
.after.working { background: var(--mt-ok); }
.after.not_working { background: var(--mt-warn); }
</style>
