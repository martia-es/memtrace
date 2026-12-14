<script setup lang="ts">
/** Pestañas de una página de detalle (y de modales). Cada pestaña lleva data-testid="tab-<id>"; el slot `trailing` va al final de la barra. El estado vive en la URL (?tab=) para que se pueda enlazar y volver atrás. La pestaña `editing` se sustituye por el slot `editing` (renombrar en el sitio); doble clic emite `rename`. */
defineProps<{ tabs: { id: string; label: string; count?: number | string; disabled?: boolean }[]; modelValue: string; editing?: string }>();
defineEmits<{ "update:modelValue": [id: string]; rename: [id: string] }>();
</script>

<template>
  <div class="tab-bar martia-tabs martia-tabs--bar" role="tablist">
    <template v-for="t in tabs" :key="t.id">
      <slot v-if="t.id === editing" name="editing" />
      <button
        v-else
      type="button"
      role="tab"
      class="tab martia-tab"
      :class="{ active: t.id === modelValue, disabled: t.disabled }"
      :disabled="t.disabled"
      :aria-selected="t.id === modelValue"
      :data-testid="`tab-${t.id}`"
      @click="$emit('update:modelValue', t.id)"
      @dblclick="$emit('rename', t.id)"
    >
      {{ t.label }}
      <span v-if="t.count !== undefined" class="tab-count martia-tab__count">{{ t.count }}</span>
    </button>
    </template>
    <slot name="trailing" />
  </div>
</template>

<style scoped>
.tab-bar { flex: none; }
</style>
