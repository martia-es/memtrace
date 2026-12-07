<script setup lang="ts">
import { Spinner as MSpinner } from "@martia_es/vue";
import { t } from "../i18n";
/**
 * Indicador de carga propio: el logo de MemTrace "destilando" trazas en conocimiento. Tres trazas (turquesa)
 * se escriben, se juntan y se funden en una barra coral.
 * `size`: sm = 18 px (inline), md = 48 px, lg = 96 px (página).
 * `tone`: `brand` pinta el logo con sus colores, turquesa y coral, directamente sobre el fondo (por defecto);
 * `current` usa solo el color del texto, para ir dentro de botones y controles.
 */
withDefaults(defineProps<{ size?: "sm" | "md" | "lg"; tone?: "brand" | "current" }>(), { size: "md", tone: "brand" });
</script>

<template>
  <MSpinner class="mt-spinner" :class="`spin-${size}`" :size="size" :tone="tone" :aria-label="t('spinner.loading')" />
</template>

<style scoped>
/* El dibujo y la animación (compatibles con Safari) son de la librería (Spinner «trazas»); aquí, los tamaños del dashboard. */
.mt-spinner { flex: none; line-height: 0; }
.spin-sm { --sp: 18px; }
.spin-md { --sp: 48px; }
.spin-lg { --sp: 96px; }
</style>
