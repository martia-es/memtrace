<script setup lang="ts">
import type { SpanNodeDto } from "@contract";
import { computed } from "vue";
import { spanHarnessFields } from "@/domain/harness-view";
import { t } from "../i18n";
import Card from "./Card.vue";

/**
 * Lo que el harness cuenta de un span y no es del núcleo (`container`, `vcs.ref`, `weldon.*`...), agrupado por prefijo.
 * Solo se pinta si el span tiene algo: sirve a cualquier harness porque solo lee atributos.
 */
const props = defineProps<{ node: SpanNodeDto }>();
const groups = computed(() => spanHarnessFields(props.node));
</script>

<template>
  <Card v-if="groups.length" as="section" padding="none" block class="harness-fields" data-testid="span-harness-fields" :aria-label="t('spanHarnessFields.title')">
    <header class="head">{{ t("spanHarnessFields.title") }}</header>
    <section v-for="group in groups" :key="group.prefix" class="group" data-testid="harness-field-group">
      <h3 class="mono">{{ group.prefix }}</h3>
      <div v-for="field in group.fields" :key="field.key" class="field">
        <span class="mono muted">{{ field.key }}</span>
        <span class="mono value">{{ field.value }}</span>
      </div>
    </section>
  </Card>
</template>

<style scoped>
.harness-fields {
  flex: none;
  padding: 12px 16px;
}
.head {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 4px;
}
.group h3 {
  margin: 10px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--mt-accent-text);
}
.field {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 0;
  border-top: 1px solid var(--mt-line);
}
.muted {
  color: var(--mt-muted);
}
.value {
  text-align: right;
  word-break: break-word;
}
</style>
