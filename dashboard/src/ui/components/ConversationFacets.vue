<script setup lang="ts">
import { reactive, watch } from "vue";
import { OPERATOR_SYMBOL, RANGE_FIELDS, boundIndex, filtersWithoutField, fromApiValue, toApiValue, withBound, type MetricFilter, type RangeBound, type RangeField } from "@/domain/conversation-filter";
import { t } from "../i18n";
import Button from "./Button.vue";
import Card from "./Card.vue";
import Checkbox from "./Checkbox.vue";
import TextInput from "./TextInput.vue";

/** Panel lateral de filtros de Conversations. Versión y harness admiten un solo valor (así es la API). */
export interface FacetOption {
  value: string;
  label: string;
  count?: number;
  /** enlace al commit, si el agente declara su repositorio */
  href?: string | null;
}

const props = defineProps<{
  grouped: boolean;
  hasErrors: boolean;
  errorCount?: number;
  slow: boolean;
  slowSeconds: number;
  filters: MetricFilter[];
  versions: FacetOption[];
  version: string;
  harnesses: FacetOption[];
  harness: string;
}>();
const emit = defineEmits<{
  "update:hasErrors": [value: boolean];
  "update:slow": [value: boolean];
  "update:filters": [value: MetricFilter[]];
  "update:version": [value: string];
  "update:harness": [value: string];
}>();

const BOUNDS: { op: RangeBound; key: "min" | "max" }[] = [{ op: "gte", key: "min" }, { op: "lte", key: "max" }];
/** lo tecleado en cada casilla; se aplica al salir de ella o con Enter */
const draft = reactive<Record<string, string>>({});
watch(
  () => props.filters,
  (filters) => {
    for (const field of RANGE_FIELDS) {
      for (const { op } of BOUNDS) {
        const found = filters[boundIndex(filters, field, op)];
        draft[`${field}:${op}`] = found ? String(fromApiValue(field, found.value)) : "";
      }
    }
  },
  { immediate: true },
);

function apply(field: RangeField, op: RangeBound) {
  const typed = draft[`${field}:${op}`] ?? "";
  const value = toApiValue(field, typed);
  if (value === undefined && typed.trim() !== "") return;
  if (value === props.filters[boundIndex(props.filters, field, op)]?.value) return;
  emit("update:filters", withBound(props.filters, field, op, value));
}

const UNIT: Partial<Record<RangeField, string>> = { latency: "s", cost: "$" };
const fieldLabel = (field: RangeField) => `${t(`conversationsFilter.field_${field}`)}${UNIT[field] ? ` (${UNIT[field]})` : ""}`;
const chipLabel = (m: MetricFilter) => {
  const value = fromApiValue(m.field, m.value);
  return `${t(`conversationsFilter.field_${m.field}`)} ${OPERATOR_SYMBOL[m.op]} ${m.field === "latency" ? `${value} s` : m.field === "cost" ? `$${value}` : value}`;
};
const removeFilter = (filter: MetricFilter) => emit("update:filters", props.filters.filter((f) => f !== filter));
</script>

<template>
  <Card as="div" padding="none" block class="facets" data-testid="filters-panel" :aria-label="t('conversationsPage.filters')">
    <fieldset>
      <legend>{{ t("conversationsPage.status") }}</legend>
      <Checkbox :model-value="hasErrors" data-testid="facet-errors" @update:model-value="$emit('update:hasErrors', Boolean($event))">
        <span class="name">{{ t("conversationsPage.with_errors") }}</span><span v-if="errorCount !== undefined" class="count">{{ errorCount }}</span>
      </Checkbox>
      <Checkbox v-if="!grouped" :model-value="slow" data-testid="facet-slow" @update:model-value="$emit('update:slow', Boolean($event))">
        <span class="name">{{ t("conversationsPage.slow_seconds_s", { seconds: slowSeconds }) }}</span>
      </Checkbox>
    </fieldset>

    <template v-if="grouped">
      <fieldset v-for="field in RANGE_FIELDS" :key="field">
        <legend>{{ fieldLabel(field) }}</legend>
        <div class="range">
          <TextInput v-for="b in BOUNDS" :key="b.op" v-model="draft[`${field}:${b.op}`]" size="sm" mono :placeholder="t(`conversationsFilter.${b.key}`)" :aria-label="`${fieldLabel(field)} ${t(`conversationsFilter.${b.key}`)}`" :data-testid="`range-${field}-${b.key}`" @change="apply(field, b.op)" @enter="apply(field, b.op)" />
        </div>
      </fieldset>
      <div v-if="filtersWithoutField(filters).length" class="chips" data-testid="filter-chips">
        <Button v-for="m in filtersWithoutField(filters)" :key="`${m.field}:${m.op}:${m.value}`" size="sm" data-testid="filter-chip" :title="t('conversationsFilter.remove')" @click="removeFilter(m)">{{ chipLabel(m) }} ✕</Button>
      </div>
    </template>

    <fieldset v-if="versions.length" data-testid="revision-filter">
      <legend>{{ t("conversationsFilter.code_version") }}</legend>
      <Checkbox v-for="v in versions" :key="v.value" :model-value="v.value === version" @update:model-value="$emit('update:version', $event ? v.value : '')">
        <span class="name">{{ v.label }}</span><a v-if="v.href" :href="v.href" target="_blank" rel="noopener noreferrer" class="commit" data-testid="facet-commit-link" :title="t('commitLink.code_version_revision', { revision: v.value })" :aria-label="t('commitLink.code_version_revision', { revision: v.label })" @click.stop @keydown.stop @keyup.stop>↗</a><span v-if="v.count !== undefined" class="count">{{ v.count }}</span>
      </Checkbox>
    </fieldset>

    <fieldset v-if="harnesses.length" data-testid="harness-filter">
      <legend>{{ t("conversationsPage.harness") }}</legend>
      <Checkbox v-for="h in harnesses" :key="h.value" :model-value="h.value === harness" @update:model-value="$emit('update:harness', $event ? h.value : '')">
        <span class="name">{{ h.label }}</span>
      </Checkbox>
    </fieldset>
  </Card>
</template>

<style scoped>
.facets { width: 232px; flex-shrink: 0; display: flex; flex-direction: column; gap: 18px; padding: 14px; box-sizing: border-box; overflow: auto; min-height: 0; }
fieldset { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; border: 0; min-width: 0; }
legend { padding: 0 0 6px; font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-muted); }
.facets :deep(.mt-check) { display: flex; font-weight: 500; }
.name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.commit { margin-left: 6px; color: var(--mt-accent-text); text-decoration: none; }
.count { margin-left: auto; font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.range { display: flex; gap: 6px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
@media (max-width: 899px) { .facets { width: 100%; max-height: 40vh; } }
</style>
