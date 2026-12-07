<script setup lang="ts">
/**
 * Selector segmentado: grupo de botones del que se elige uno (`v-model` = valor) o varios (`multiple`,
 * `v-model` = array). Cada botón expone `aria-pressed`. Una opción puede llevar `count`, `testid` y `class`.
 * Con `role="tablist"` (prop `tabs`) se anuncia como pestañas en lugar de grupo.
 */
export interface SegmentOption {
  value: string | number | null;
  label: string;
  count?: number | string;
  disabled?: boolean;
  testid?: string;
  class?: string;
}

const props = withDefaults(defineProps<{ options: SegmentOption[]; modelValue: unknown; multiple?: boolean; size?: "md" | "sm"; disabled?: boolean; ariaLabel?: string; tabs?: boolean }>(), {
  multiple: false,
  size: "md",
  disabled: false,
  ariaLabel: undefined,
  tabs: false,
});
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const isOn = (v: SegmentOption["value"]) => (props.multiple && Array.isArray(props.modelValue) ? props.modelValue.includes(v) : props.modelValue === v);
function pick(v: SegmentOption["value"]) {
  if (!props.multiple) return emit("update:modelValue", v);
  const cur = Array.isArray(props.modelValue) ? props.modelValue : [];
  emit("update:modelValue", cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
}
</script>

<template>
  <div class="mt-segmented martia-seg" :class="{ small: size === 'sm', 'martia-seg--sm': size === 'sm' }" :role="tabs ? 'tablist' : 'group'" :aria-label="ariaLabel">
    <button
      v-for="o in options"
      :key="String(o.value)"
      type="button"
      :class="['martia-seg__item', o.class]"
      :role="tabs ? 'tab' : undefined"
      :aria-pressed="isOn(o.value)"
      :aria-selected="tabs ? isOn(o.value) : undefined"
      :disabled="disabled || o.disabled"
      :data-testid="o.testid"
      @click="pick(o.value)"
    >
      <slot name="option" :option="o">{{ o.label }}</slot>
      <span v-if="o.count !== undefined" class="mono count martia-seg__count">{{ o.count }}</span>
    </button>
  </div>
</template>
