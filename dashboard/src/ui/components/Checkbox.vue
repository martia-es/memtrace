<script setup lang="ts">
import { computed, useAttrs } from "vue";

/**
 * Casilla única del dashboard. Sin contenido en el slot es solo el control (para celdas de tabla
 * o dentro de una fila ya envuelta en <label>); con contenido envuelve control + texto en un <label>.
 * Admite v-model booleano o de array (con `value`) y también el patrón `:checked` + `@change`.
 * `variant="switch"` pinta un interruptor. Atributos (data-testid, aria-*, @change…) caen en el <input>.
 */
defineOptions({ inheritAttrs: false });

interface Props {
  modelValue?: boolean | unknown[] | null;
  value?: unknown;
  disabled?: boolean;
  variant?: "box" | "switch";
}

const props = withDefaults(defineProps<Props>(), { modelValue: undefined, value: undefined, disabled: false, variant: "box" });
const emit = defineEmits<{ "update:modelValue": [value: boolean | unknown[]] }>();

const attrs = useAttrs();
const wrapperAttrs = computed(() => ({ class: attrs.class, style: attrs.style }));
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs;
  return rest;
});

const controlled = computed(() => props.modelValue !== undefined);
const checked = computed(() => (Array.isArray(props.modelValue) ? props.modelValue.includes(props.value) : Boolean(props.modelValue)));

function onChange(event: Event) {
  if (!controlled.value) return;
  const on = (event.target as HTMLInputElement).checked;
  if (Array.isArray(props.modelValue)) {
    const without = props.modelValue.filter((v) => v !== props.value);
    emit("update:modelValue", on ? [...without, props.value] : without);
  } else emit("update:modelValue", on);
}
</script>

<template>
  <label v-if="$slots.default" class="mt-check" :class="[`v-${variant}`, { 'is-disabled': disabled }]" v-bind="wrapperAttrs">
    <input type="checkbox" :class="variant === 'switch' ? 'box sr martia-switch' : 'box martia-check'" :checked="controlled ? checked : undefined" :disabled="disabled" @change="onChange" v-bind="inputAttrs" />
    <slot />
  </label>
  <input v-else type="checkbox" class="box martia-check" :checked="controlled ? checked : undefined" :disabled="disabled" @change="onChange" v-bind="{ ...inputAttrs, ...wrapperAttrs }" />
</template>

<style scoped>
.mt-check { display: inline-flex; align-items: center; gap: 8px; font-size: var(--mt-fs-md); font-weight: 600; color: var(--mt-ink); cursor: pointer; }
.mt-check.is-disabled { opacity: 0.5; cursor: not-allowed; }
.box:focus-visible { outline: none; box-shadow: var(--martia-ring); }
</style>
