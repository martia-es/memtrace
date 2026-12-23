<script setup lang="ts">
import Button from "./Button.vue";
import { t } from "../i18n";

/**
 * Barra de acciones de la selección múltiple de una tabla (Conversations / Traces): cuántas filas hay marcadas y
 * a dónde se pueden enviar. Solo avisa; los diálogos los abre la página.
 */
defineProps<{ count: number; max: number; comparable?: boolean }>();
defineEmits<{ compare: []; dataset: []; queue: []; clear: [] }>();
</script>

<template>
  <div class="bulk" role="toolbar" :aria-label="t('bulkSelection.actions')" data-testid="bulk-bar">
    <strong data-testid="bulk-count">{{ t("bulkSelection.selected", { count }) }}</strong>
    <span v-if="count >= max" class="muted" data-testid="bulk-max">{{ t("bulkSelection.max_reached", { max }) }}</span>
    <span class="spacer" />
    <Button v-if="comparable" size="sm" variant="primary" data-testid="bulk-compare" @click="$emit('compare')">{{ t("bulkSelection.compare") }}</Button>
    <Button size="sm" :variant="comparable ? 'secondary' : 'primary'" data-testid="bulk-dataset" @click="$emit('dataset')">{{ t("bulkSelection.add_to_dataset") }}</Button>
    <Button size="sm" data-testid="bulk-queue" @click="$emit('queue')">{{ t("bulkSelection.add_to_queue") }}</Button>
    <Button size="sm" data-testid="bulk-clear" @click="$emit('clear')">{{ t("bulkSelection.clear") }}</Button>
  </div>
</template>

<style scoped>
.bulk {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--mt-line);
  background: var(--mt-soft);
}
.spacer {
  flex: 1;
}
.muted {
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
}
</style>
