<script setup lang="ts">
/** Panel lateral derecho: para tareas largas sin perder de vista la página de debajo. Los `Modal` abiertos desde dentro quedan por encima. */
import Button from "./Button.vue";
import { t } from "../i18n";
defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Teleport to="body">
    <div class="drawer-backdrop" @click="emit('close')" />
    <aside class="drawer" role="dialog" aria-modal="true" :aria-label="title" @keydown.esc="emit('close')">
      <header class="head">
        <h2>{{ title }}</h2>
        <Button variant="icon" :aria-label="t('modal.close')" data-testid="drawer-close" @click="emit('close')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </Button>
      </header>
      <div class="body">
        <slot />
      </div>
    </aside>
  </Teleport>
</template>

<style scoped>
.drawer-backdrop { position: fixed; inset: 0; z-index: 990; background: var(--martia-overlay); }
.drawer {
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 991; width: min(1000px, 100vw);
  display: flex; flex-direction: column; background: var(--mt-bg); border-left: 1px solid var(--mt-line); box-shadow: var(--mt-shadow-float);
  animation: drawer-in 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}
@keyframes drawer-in { from { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
.head { flex: none; display: flex; align-items: center; justify-content: space-between; padding: 16px 24px; border-bottom: 1px solid var(--mt-line); }
.head h2 { margin: 0; font-size: 17px; font-weight: 800; letter-spacing: -0.01em; color: var(--mt-ink); }
.body { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 24px; display: flex; flex-direction: column; }
</style>
