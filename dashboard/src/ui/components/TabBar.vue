<script setup lang="ts">
/** Pestañas de una página de detalle (y de modales). Cada pestaña lleva data-testid="tab-<id>"; el slot `trailing` va al final de la barra. El estado vive en la URL (?tab=) para que se pueda enlazar y volver atrás. La pestaña `editing` se sustituye por el slot `editing` (renombrar en el sitio); doble clic emite `rename`. */
defineProps<{ tabs: { id: string; label: string; count?: number | string; disabled?: boolean; icon?: string }[]; modelValue: string; editing?: string }>();
defineEmits<{ "update:modelValue": [id: string]; rename: [id: string] }>();
</script>

<template>
  <div class="tab-bar">
    <div class="tab-track" role="tablist">
      <template v-for="t in tabs" :key="t.id">
        <slot v-if="t.id === editing" name="editing" />
        <button
          v-else
          type="button"
          role="tab"
          class="tab"
          :class="{ active: t.id === modelValue, disabled: t.disabled }"
          :disabled="t.disabled"
          :aria-selected="t.id === modelValue"
          :data-testid="`tab-${t.id}`"
          @click="$emit('update:modelValue', t.id)"
          @dblclick="$emit('rename', t.id)"
        >
          <svg v-if="t.icon" class="tab-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="t.icon" /></svg>
          {{ t.label }}
          <span v-if="t.count !== undefined" class="tab-count">{{ t.count }}</span>
        </button>
      </template>
    </div>
    <slot name="trailing" />
  </div>
</template>

<style scoped>
.tab-bar { flex: none; display: flex; align-items: center; gap: 12px; min-width: 0; }
/* se desliza en horizontal sin barra; en vertical no hay nada que desborde */
.tab-track { display: flex; gap: 4px; max-width: 100%; padding: 4px; background: var(--mt-line-2); border-radius: var(--mt-radius-lg); overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.tab-track::-webkit-scrollbar { display: none; }
.tab { flex: none; display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px; border: 1px solid transparent; border-radius: var(--mt-radius-sm); background: none; color: var(--mt-muted); font: inherit; font-size: var(--mt-fs-md); font-weight: 700; white-space: nowrap; cursor: pointer; }
.tab:hover { color: var(--mt-ink); }
.tab.active { background: var(--mt-card); border-color: var(--mt-line); color: var(--mt-accent-text); }
.tab:focus-visible { outline: 2px solid var(--mt-accent); outline-offset: -2px; }
.tab:disabled { opacity: 0.5; cursor: default; }
.tab-count { padding: 2px 7px; border-radius: var(--mt-radius-xs); background: var(--mt-line); color: var(--mt-muted); font-size: var(--mt-fs-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
.tab.active .tab-count { background: var(--mt-accent-soft); color: var(--mt-accent-text); }
</style>
