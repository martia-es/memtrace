<script setup lang="ts">
import { computed } from "vue";

/**
 * Etiqueta compacta única del dashboard (estados, deltas, roles, tags). El color comunica estado:
 * ok / error / warn / info / highlight; `accent` es el énfasis sólido de la organización y
 * `neutral` el valor por defecto. `dot` antepone un punto (chip de estado, ADR-048).
 * El aspecto lo pone la librería (Badge); `highlight` no existe allí y se resuelve aquí.
 * La clase raíz sigue siendo `mt-pill` para que las páginas puedan afinar variantes locales.
 */
interface Props {
  tone?: "neutral" | "ok" | "error" | "warn" | "info" | "highlight" | "accent";
  outline?: boolean;
  mono?: boolean;
  dot?: boolean;
}

const props = withDefaults(defineProps<Props>(), { tone: "neutral", outline: false, mono: false, dot: false });

const LIB_TONE = { neutral: "neutral", ok: "ok", error: "err", warn: "warn", info: "accent", highlight: "neutral", accent: "accent" } as const;

const classes = computed(() => [
  "mt-pill",
  `t-${props.tone}`,
  "martia-badge",
  "martia-badge--sm",
  `martia-badge--${LIB_TONE[props.tone]}`,
  { "martia-badge--solid": props.tone === "accent" && !props.outline, "martia-badge--outline": props.outline, "martia-mono": props.mono, outline: props.outline, mono: props.mono, "with-dot": props.dot },
]);
</script>

<template>
  <span :class="classes">
    <span v-if="dot" class="martia-badge__dot dot" aria-hidden="true" />
    <slot />
  </span>
</template>

<style scoped>
/* :where() mantiene la especificidad baja: las variantes locales de cada página siempre ganan */
.mt-pill:where(.t-highlight) { background: var(--mt-highlight-soft); color: var(--mt-highlight-ink); --b-dot: var(--mt-highlight-ink); }
.mt-pill.outline:where(.t-highlight) { background: transparent; }
.mt-pill.mono { font-family: var(--mt-mono); }
</style>
