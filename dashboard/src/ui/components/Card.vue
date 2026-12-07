<script setup lang="ts">
/**
 * Superficie base del dashboard: fondo de tarjeta, borde fino y radio. Es una columna flex para que
 * cabecera y cuerpo se apilen con `gap`. Los atributos (class, data-testid, aria-*) caen en la raíz.
 * - `padding`: `md` (por defecto), `sm`, `lg` o `none` (contenido a sangre: tablas, listas con filas propias);
 * - `gap`: separación entre hijos (`none`, `sm`, `md`);
 * - `tone="danger"`: borde de error; `as`: etiqueta HTML (section, li, article…) o componente registrado (router-link);
 * - `block`: layout de bloque normal en vez de columna flex (para contenedores con su propio layout).
 */
withDefaults(defineProps<{ as?: string; padding?: "none" | "sm" | "md" | "lg"; gap?: "none" | "sm" | "md"; tone?: "default" | "danger"; block?: boolean }>(), {
  as: "div",
  block: false,
  padding: "md",
  gap: "none",
  tone: "default",
});
</script>

<template>
  <component :is="as" class="mt-card martia-card" :class="[`p-${padding}`, `g-${gap}`, { danger: tone === 'danger', flow: block }]"><slot /></component>
</template>

<style scoped>
/* El aspecto base lo pone la librería (martia-card); aquí solo la composición propia del dashboard.
   :where() mantiene la especificidad baja: la página puede ajustar su tarjeta con una clase local. */
:where(.mt-card) { display: flex; flex-direction: column; min-width: 0; --martia-card-pad: 14px 16px; box-shadow: var(--mt-shadow); }
:where(.mt-card.flow) { display: block; flex-direction: row; }
:where(.mt-card.danger) { border-color: var(--mt-err); }
:where(.mt-card.p-none) { --martia-card-pad: 0; }
:where(.mt-card.p-sm) { --martia-card-pad: 12px 14px; }
:where(.mt-card.p-lg) { --martia-card-pad: 18px 20px; }
:where(.mt-card.g-sm) { gap: 8px; }
:where(.mt-card.g-md) { gap: 12px; }
</style>
