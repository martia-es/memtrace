<script setup lang="ts">
/**
 * Chip conmutable (filtro, selección de pasos, pregunta sugerida). `pressed` lo marca como activo y se anuncia
 * con aria-pressed; `count` pinta una cifra secundaria. Atributos y @click caen sobre el <button>.
 */
withDefaults(defineProps<{ pressed?: boolean; count?: number | string }>(), { pressed: false, count: undefined });
</script>

<template>
  <button type="button" class="mt-chip martia-filter" :class="{ on: pressed }" :aria-pressed="pressed">
    <slot />
    <span v-if="count !== undefined" class="n">{{ count }}</span>
  </button>
</template>

<style scoped>
.n { color: var(--mt-muted); font-size: var(--mt-fs-sm); font-variant-numeric: tabular-nums; }
.on .n { color: inherit; opacity: 0.8; }
</style>
