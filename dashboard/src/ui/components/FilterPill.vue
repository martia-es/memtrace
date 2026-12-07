<script setup lang="ts">
import { FilterMenu } from "@martia_es/vue";
import { t } from "../i18n";

/** Filtro compacto con etiqueta y valor («Estado: Todos»). El menú y el aspecto son de `FilterMenu` (@martia_es/vue). */
export interface PillOption {
  label: string;
  value: string;
}

defineProps<{ label: string; modelValue: string | undefined; options: PillOption[]; allLabel?: string }>();
defineEmits<{ "update:modelValue": [string | undefined] }>();
</script>

<template>
  <FilterMenu
    class="pill"
    :label="label"
    :model-value="modelValue"
    :options="options"
    :all-label="allLabel ?? t('filterPill.all')"
    :empty-label="t('filterPill.no_options')"
    @update:model-value="(v) => $emit('update:modelValue', v)"
  />
</template>

<style scoped>
/* El chip y su menú son de la librería (FilterMenu); aquí, la forma propia del dashboard: rectangular de 36 px. */
.pill :deep(.martia-filter--menu) { height: 36px; padding: 0 14px; border-radius: var(--mt-radius-lg); font-weight: 500; }
.pill :deep(.martia-filter--menu.is-active) { border-color: var(--mt-accent); background: var(--wf-selected); color: var(--mt-ink); }
</style>
