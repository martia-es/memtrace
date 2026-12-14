<script setup lang="ts">
/** Panel «Add a block» del editor de informes: cada tipo de bloque con una vista previa de cómo queda. */
import Card from "./Card.vue";
import Select from "./Select.vue";
import { t } from "../i18n";

defineProps<{ sections: { value: string; label: string }[]; target: string }>();
defineEmits<{ "update:target": [id: string]; add: [kind: "chart" | "kpi" | "text" | "section"] }>();

const KINDS = ["chart", "kpi", "text", "section"] as const;
</script>

<template>
  <Card class="add-block" gap="sm">
    <div class="head">
      <span class="title">{{ t("reportAddBlock.add_a_block") }}</span>
      <Select v-if="sections.length > 1" :model-value="target" :options="sections" :aria-label="t('reportAddBlock.add_to')" @update:model-value="$emit('update:target', String($event))" />
    </div>
    <div class="kinds">
      <Card v-for="kind in KINDS" :key="kind" as="button" type="button" padding="sm" gap="sm" class="kind" :data-testid="`add-${kind}`" @click="$emit('add', kind)">
        <span class="preview" aria-hidden="true">
          <span v-if="kind === 'chart'" class="bars"><i v-for="h in [45, 85, 60, 95, 55]" :key="h" :style="{ height: `${h}%` }" /></span>
          <template v-else-if="kind === 'kpi'"><small>{{ t("reportAddBlock.sample_kpi") }}</small><strong>1,284</strong></template>
          <template v-else-if="kind === 'text'"><i v-for="w in [40, 95, 85, 60]" :key="w" class="line" :style="{ width: `${w}%` }" /></template>
          <template v-else><strong class="section-title">▾ {{ t("reportAddBlock.sample_section") }}</strong><span class="columns"><i /><i /></span></template>
        </span>
        <span class="name">+ {{ t(`reportAddBlock.${kind}`) }}</span>
        <span class="hint">{{ t(`reportAddBlock.${kind}_hint`) }}</span>
      </Card>
    </div>
  </Card>
</template>

<style scoped>
.add-block { background: var(--mt-soft); }
.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.title { font-size: 12px; font-weight: 700; color: var(--mt-muted); text-transform: uppercase; letter-spacing: 0.04em; }
.kinds { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
.kind { text-align: left; font: inherit; color: var(--mt-ink); cursor: pointer; }
.kind:hover { border-color: var(--mt-accent); }
.preview { display: flex; flex-direction: column; justify-content: center; gap: 5px; height: 64px; padding: 0 10px; border-radius: 6px; background: var(--mt-soft); }
.bars { display: flex; align-items: flex-end; gap: 8px; height: 48px; }
.bars i { flex: 1; border-radius: 1px; background: var(--mt-accent); }
.preview small { font-size: 10px; font-weight: 700; color: var(--mt-muted); }
.preview strong { font-size: 22px; font-weight: 700; line-height: 1.1; }
.preview .section-title { font-size: 12px; }
.line { height: 5px; border-radius: 2px; background: var(--mt-line); }
.columns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.columns i { height: 22px; border-radius: 3px; background: var(--mt-line); }
.name { font-size: 12.5px; font-weight: 700; }
.hint { font-size: 11.5px; color: var(--mt-muted); }
</style>
