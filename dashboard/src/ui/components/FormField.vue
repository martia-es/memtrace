<script setup lang="ts">
/**
 * Campo de formulario: etiqueta + control (slot) + pista y error opcionales. Al ser un <label>
 * que envuelve el control, la etiqueta queda asociada sin necesidad de `for`/`id`.
 * Los atributos (class, data-testid…) caen sobre el <label>.
 */
withDefaults(defineProps<{ label: string; hint?: string; error?: string | null; as?: "label" | "div" }>(), { hint: undefined, error: undefined, as: "label" });
</script>

<template>
  <component :is="as" class="mt-field martia-field">
    <span class="lbl martia-field__label">{{ label }}</span>
    <slot />
    <span v-if="hint && !error" class="hint martia-field__help">{{ hint }}</span>
    <span v-if="error" class="err martia-field__error" role="alert">{{ error }}</span>
  </component>
</template>
