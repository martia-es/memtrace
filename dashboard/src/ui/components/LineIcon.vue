<script setup lang="ts">
/** Icono de línea (trazo SVG de `tab-icons.ts`) que hereda el color del texto; decorativo, el botón ya lleva su texto. */
withDefaults(defineProps<{ path: string; size?: number }>(), { size: 14 });
</script>

<template>
  <svg class="line-icon" :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="path" /></svg>
</template>

<style scoped>
.line-icon { flex: none; margin-right: 6px; vertical-align: -2px; }
</style>
