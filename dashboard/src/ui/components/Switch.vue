<script setup lang="ts">
/**
 * Interruptor de encendido y apagado para algo que se activa al instante (pausar una alerta). Se anuncia como `switch`
 * con aria-checked; el nombre accesible lo pone quien lo usa con `aria-label`. Atributos y @click caen sobre el <button>.
 */
withDefaults(defineProps<{ on?: boolean }>(), { on: false });
</script>

<template>
  <button type="button" class="mt-switch martia-switch" :class="{ on }" role="switch" :aria-checked="on"></button>
</template>
