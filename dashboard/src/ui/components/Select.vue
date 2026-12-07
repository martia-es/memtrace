<script setup lang="ts" generic="T extends string | number">
import { SelectMenu } from "@martia_es/vue";
import { t } from "../i18n";

/**
 * Selector de una opción. El aspecto, el menú flotante y la navegación con teclado (↑ ↓ Inicio Fin Esc) son los de
 * `SelectMenu` de @martia_es/vue; aquí se conserva el contrato propio (`v-model`, textos traducidos).
 * Los atributos (data-testid, aria-*, id) caen sobre el botón; `class` y `style`, sobre la raíz.
 */
defineOptions({ inheritAttrs: false });

interface Option {
  label: string;
  value: T;
}

interface Props {
  modelValue: T | null;
  options: Option[];
  loading?: boolean;
  placeholder?: string;
  disabled?: boolean;
}

withDefaults(defineProps<Props>(), {
  loading: false,
  disabled: false,
  get placeholder() { return t("select.select"); },
});

const emit = defineEmits<{ "update:modelValue": [value: T] }>();
</script>

<template>
  <SelectMenu
    class="select"
    v-bind="$attrs"
    :model-value="modelValue"
    :options="options"
    :loading="loading"
    :loading-label="t('select.loading')"
    :disabled="disabled"
    :placeholder="placeholder"
    @update:model-value="(v) => emit('update:modelValue', v as T)"
  />
</template>
