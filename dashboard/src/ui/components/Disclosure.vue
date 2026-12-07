<script setup lang="ts">
import { Disclosure } from "@martia_es/vue";

/**
 * Sección plegable: cabecera pulsable (slot `head`) y cuerpo (slot por defecto) visible solo si está abierta.
 * El estado lo lleva quien la usa (`open` + evento `toggle`) para poder recordarlo en la URL o en el almacenamiento.
 * `toggleTestid` va al botón de la cabecera; el resto de atributos (data-testid…) al contenedor.
 */
defineProps<{ open: boolean; toggleTestid?: string }>();
defineEmits<{ toggle: [] }>();
</script>

<template>
  <Disclosure class="mt-fold" :open="open" :toggle-testid="toggleTestid" @toggle="$emit('toggle')">
    <template #head><slot name="head" /></template>
    <slot />
  </Disclosure>
</template>

<style scoped>
/* La mecánica y la accesibilidad son de la librería (Disclosure); aquí, el aspecto de lista plegable del dashboard. */
.mt-fold { border-bottom: 1px solid var(--mt-line); }
.mt-fold:last-child { border-bottom: none; }
.mt-fold :deep(.martia-fold__head) { align-items: baseline; padding: 12px 16px; border-radius: 0; }
.mt-fold :deep(.martia-fold__head:hover) { background: var(--mt-bg); }
.mt-fold :deep(.martia-fold__chev) { font-family: var(--mt-mono); width: auto; }
.mt-fold :deep(.martia-fold__body) { margin: 0; padding-bottom: 8px; }
</style>
