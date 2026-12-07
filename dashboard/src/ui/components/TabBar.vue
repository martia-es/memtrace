<script setup lang="ts">
/** Pestañas de una página de detalle (y de modales). Cada pestaña lleva data-testid="tab-<id>"; el slot `trailing` va al final de la barra. El estado vive en la URL (?tab=) para que se pueda enlazar y volver atrás. */
defineProps<{ tabs: { id: string; label: string; count?: number | string; disabled?: boolean }[]; modelValue: string }>();
defineEmits<{ "update:modelValue": [id: string] }>();
</script>

<template>
  <div class="tab-bar martia-tabs martia-tabs--bar" role="tablist">
    <button
      v-for="t in tabs"
      :key="t.id"
      type="button"
      role="tab"
      class="tab martia-tab"
      :class="{ active: t.id === modelValue, disabled: t.disabled }"
      :disabled="t.disabled"
      :aria-selected="t.id === modelValue"
      :data-testid="`tab-${t.id}`"
      @click="$emit('update:modelValue', t.id)"
    >
      {{ t.label }}
      <span v-if="t.count !== undefined" class="tab-count martia-tab__count">{{ t.count }}</span>
    </button>
    <slot name="trailing" />
  </div>
</template>

<style scoped>
.tab-bar { flex: none; }
</style>
