<script setup lang="ts">
import { computed, ref } from "vue";
import { FILTER_OPERATORS, METRIC_FIELDS, OPERATOR_SYMBOL, toApiValue, type FilterOperator, type MetricField, type MetricFilter } from "@/domain/conversation-filter";
import { t } from "../i18n";
import { TAB_ICONS } from "../tab-icons";
import Button from "./Button.vue";
import LineIcon from "./LineIcon.vue";
import Select from "./Select.vue";
import TextInput from "./TextInput.vue";

/** Fila «campo · operador · valor» para añadir un filtro por cifras; los filtros activos los pinta la página como chips. */
const props = defineProps<{ modelValue: MetricFilter[]; max?: number }>();
const emit = defineEmits<{ "update:modelValue": [value: MetricFilter[]] }>();

const field = ref<MetricField>("latency");
const op = ref<FilterOperator>("gt");
const typed = ref("");

const fieldOptions = computed(() => METRIC_FIELDS.map((value) => ({ value, label: t(`conversationsFilter.field_${value}`) })));
const opOptions = FILTER_OPERATORS.map((value) => ({ value, label: OPERATOR_SYMBOL[value] }));
const value = computed(() => toApiValue(field.value, typed.value));
const full = computed(() => props.modelValue.length >= (props.max ?? 8));

function add() {
  if (value.value === undefined || full.value) return;
  emit("update:modelValue", [...props.modelValue, { field: field.value, op: op.value, value: value.value }]);
  typed.value = "";
}
</script>

<template>
  <div class="builder" data-testid="filter-builder" @keydown.enter.prevent="add">
    <Select v-model="field" :options="fieldOptions" class="b-field" :aria-label="t('conversationsFilter.field')" data-testid="filter-field" />
    <Select v-model="op" :options="opOptions" class="b-op" :aria-label="t('conversationsFilter.operator')" data-testid="filter-op" />
    <TextInput v-model="typed" size="sm" mono :clearable="false" class="b-value" :placeholder="t(`conversationsFilter.hint_${field}`)" :aria-label="t('conversationsFilter.value')" data-testid="filter-value" />
    <Button size="sm" :disabled="value === undefined || full" data-testid="filter-add" @click="add"><LineIcon :path="TAB_ICONS.plus" />{{ t("conversationsFilter.add") }}</Button>
  </div>
</template>

<style scoped>
.builder { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.b-field { width: 160px; }
.b-op { width: 76px; }
.b-value { width: 150px; }
</style>
