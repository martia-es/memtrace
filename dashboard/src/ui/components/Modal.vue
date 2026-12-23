<script setup lang="ts">
import Button from "./Button.vue";
import { t } from "../i18n";
defineProps<{ title: string; medium?: boolean; wide?: boolean; full?: boolean; fixed?: boolean }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop martia-modal-backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
      <div class="modal-card martia-modal martia-modal--plain" :class="{ medium, wide, full, 'fixed-height': fixed }" role="dialog" aria-modal="true" :aria-label="title">
        <div class="modal-header martia-modal__head">
          <h2 class="martia-modal__title">{{ title }}</h2>
          <Button variant="icon" class="modal-close" :aria-label="t('modal.close')" @click="emit('close')">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </Button>
        </div>
        <div class="modal-body martia-modal__body">
          <slot />
        </div>
        <div v-if="$slots.footer" class="modal-footer martia-modal__foot">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* Estructura y colores: librería (martia-modal). Aquí, los anchos propios del dashboard y la variante a pantalla casi completa. */
/* La librería pone el fondo en `grid; place-items: center` con columna implícita: una columna que se dimensiona por el contenido deja el recuadro pegado a la izquierda cuando este es ancho (Settings). Se fija a todo el ancho. */
.modal-backdrop { grid-template-columns: minmax(0, 1fr); }
.modal-card { --w: 440px; max-width: calc(100vw - 16px); overflow: auto; box-shadow: var(--mt-shadow-float); }
.modal-card.medium { --w: 680px; }
.modal-card.wide { --w: 1100px; }
.modal-card.full { --w: 1500px; height: calc(100vh - 40px); }
.modal-card.full .modal-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.modal-card.fixed-height { height: min(780px, calc(100vh - 40px)); overflow: hidden; }
.modal-card.fixed-height .modal-body { flex: 1; min-height: 0; overflow-y: auto; padding-right: 4px; }
.modal-header { align-items: center; justify-content: space-between; }
.modal-close { flex-shrink: 0; }
</style>
