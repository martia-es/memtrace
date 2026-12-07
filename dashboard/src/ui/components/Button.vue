<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { buttonClass } from "@martia_es/vue";

/**
 * Botón de acción único del dashboard. El aspecto lo pone la librería (@martia_es/css); este
 * componente conserva el contrato propio (variantes, `to`, `loading`) y la clase `mt-btn`, de la
 * que dependen algunas páginas para posicionarlo. Los atributos (data-testid, aria-*, class,
 * listeners) caen sobre el <button>.
 */
interface Props {
  /** primary = acción principal · secondary = acción neutra con borde · danger = destructiva · link = texto · icon = solo icono */
  variant?: "primary" | "secondary" | "danger" | "link" | "icon";
  size?: "md" | "sm";
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  /** Deshabilita el botón y muestra un spinner antes del texto. */
  loading?: boolean;
  /** Si se indica, se renderiza como enlace de vue-router con el mismo aspecto. */
  to?: RouteLocationRaw;
}

const props = withDefaults(defineProps<Props>(), { variant: "secondary", size: "md", type: "button", disabled: false, loading: false, to: undefined });

const classes = computed(() => {
  const base = ["mt-btn", `v-${props.variant}`, `s-${props.size}`, { loading: props.loading }];
  if (props.variant === "link") return [...base, "mt-link"];
  if (props.variant === "icon") return [...base, "martia-icon-btn", { "martia-icon-btn--sm": props.size === "sm" }];
  if (props.variant === "danger") return [...base, buttonClass({ variant: "outline", size: props.size, className: "mt-danger" })];
  return [...base, buttonClass({ variant: props.variant === "primary" ? "primary" : "outline", size: props.size })];
});
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="classes">
    <slot />
  </RouterLink>
  <button v-else :type="type" :class="classes" :disabled="disabled || loading" :aria-busy="loading || undefined">
    <span v-if="loading" class="martia-btn__spinner spin" aria-hidden="true" />
    <slot />
  </button>
</template>

<style scoped>
/* Variantes que la librería no trae: texto puro y peligro con borde. */
.mt-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: auto;
  padding: 0;
  border: 0;
  background: none;
  color: var(--mt-accent-text);
  font: inherit;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  text-decoration: none;
  border-radius: var(--mt-radius-xs);
}
.mt-link:not(:disabled):hover { text-decoration: underline; }
.mt-link:disabled { opacity: 0.5; cursor: not-allowed; }
.mt-danger { color: var(--mt-err-ink); border-color: var(--mt-err); }
.mt-danger:not(:disabled):hover { background: var(--mt-err-bg); border-color: var(--mt-err); color: var(--mt-err-ink); }
</style>
