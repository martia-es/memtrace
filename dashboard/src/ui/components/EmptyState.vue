<script setup lang="ts">
import { ref } from "vue";
import Disclosure from "./Disclosure.vue";

/**
 * El único estado vacío del dashboard (docs/ui-conventions.md §12). Variantes:
 * `page` (tarjeta propia, para una pantalla sin datos), `plain` (igual sin marco, dentro de una tarjeta que ya existe)
 * y `compact` (hueco de un panel). Botones en `actions`; ayuda extra en `help`, siempre plegada al llegar.
 */
withDefaults(defineProps<{ icon: string; title?: string; variant?: "page" | "plain" | "compact"; helpLabel?: string; helpTestid?: string }>(), {
  title: undefined,
  variant: "plain",
  helpLabel: undefined,
  helpTestid: undefined,
});
const helpOpen = ref(false);
</script>

<template>
  <div class="mt-empty" :class="[`mt-empty--${variant}`, { 'martia-card': variant === 'page' }]">
    <div class="martia-empty martia-empty--compact">
      <span class="martia-empty__icon"><q-icon :name="icon" :size="variant === 'compact' ? '20px' : '28px'" /></span>
      <h3 v-if="title" class="martia-empty__title">{{ title }}</h3>
      <p v-if="$slots.default" class="martia-empty__body"><slot /></p>
      <div v-if="$slots.actions" class="martia-empty__actions"><slot name="actions" /></div>
    </div>
    <Disclosure v-if="$slots.help" class="mt-empty__help" :open="helpOpen" :toggle-testid="helpTestid" @toggle="helpOpen = !helpOpen">
      <template #head>{{ helpLabel }}</template>
      <div class="mt-empty__help-body"><slot name="help" /></div>
    </Disclosure>
  </div>
</template>

<style scoped>
.mt-empty { width: 100%; }
.mt-empty--page { --martia-card-pad: 0; box-shadow: var(--mt-shadow); }
.martia-empty { border: 0; background: none; padding: 32px 24px; }
.martia-empty__actions { flex-wrap: wrap; justify-content: center; }
.mt-empty--compact .martia-empty { padding: 18px 12px; }
.mt-empty--compact .martia-empty__icon { width: 36px; height: 36px; margin-bottom: 4px; }
.mt-empty__help { border-top: 1px solid var(--mt-line); }
.mt-empty__help-body { padding: 0 16px 8px; text-align: left; }
</style>
