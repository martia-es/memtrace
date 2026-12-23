<script setup lang="ts">
/** Opción de un `Menu` (con `href`, enlace externo en pestaña nueva). `active` la marca como elegida (y la anuncia con aria-pressed); `danger` para acciones destructivas. */
withDefaults(defineProps<{ active?: boolean; danger?: boolean; disabled?: boolean; href?: string }>(), { active: undefined, danger: false, disabled: false, href: undefined });
</script>

<template>
  <a v-if="href" :href="href" target="_blank" rel="noopener noreferrer" role="menuitem" class="mt-menu-item martia-menu__item"><slot /></a>
  <button v-else type="button" role="menuitem" class="mt-menu-item martia-menu__item" :class="{ active, danger, 'martia-menu__item--danger': danger }" :aria-pressed="active" :disabled="disabled"><slot /></button>
</template>

<style scoped>
.mt-menu-item { box-sizing: border-box; text-decoration: none; text-align: left; font: inherit; font-size: var(--mt-fs-md); }
.mt-menu-item:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
