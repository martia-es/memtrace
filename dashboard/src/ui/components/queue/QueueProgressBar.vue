<script setup lang="ts">
import { computed } from "vue";

/** Barra de avance de una cola. */
const props = defineProps<{ done: number; total: number; label: string }>();
const percent = computed(() => (props.total ? Math.round((props.done / props.total) * 100) : 0));
</script>

<template>
  <div class="bar" role="progressbar" :aria-label="label" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100"><div class="fill" :style="{ width: `${percent}%` }" /></div>
</template>

<style scoped>
.bar { height: 8px; border-radius: 999px; background: var(--mt-line); overflow: hidden; }
.fill { height: 100%; background: var(--mt-accent); }
</style>
