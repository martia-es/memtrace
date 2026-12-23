<script setup lang="ts">
import type { SpanNodeDto } from "@contract";
import { computed, ref } from "vue";
import { harnessFieldJson, spanHarnessFields } from "@/domain/harness-view";
import { t } from "../i18n";
import Card from "./Card.vue";
import Disclosure from "./Disclosure.vue";
import JsonBlock from "./JsonBlock.vue";
import Pill from "./Pill.vue";

/**
 * Lo que el harness cuenta de un span y no es del núcleo (`container`, `vcs.ref`, `weldon.*`...), agrupado por prefijo.
 * Cerrado es una línea con el recuento; cada grupo se abre aparte y los valores JSON salen formateados.
 * Solo se pinta si el span tiene algo: sirve a cualquier harness porque solo lee atributos.
 */
const props = defineProps<{ node: SpanNodeDto }>();
const groups = computed(() => spanHarnessFields(props.node));
const fieldCount = computed(() => groups.value.reduce((n, g) => n + g.fields.length, 0));

const open = ref(false);
const openGroups = ref(new Set<string>());
function toggleGroup(prefix: string) {
  const next = new Set(openGroups.value);
  if (!next.delete(prefix)) next.add(prefix);
  openGroups.value = next;
}
</script>

<template>
  <Card v-if="groups.length" as="section" padding="none" block class="harness-fields" data-testid="span-harness-fields" :aria-label="t('spanHarnessFields.title')">
    <Disclosure :open="open" toggle-testid="harness-fields-toggle" @toggle="open = !open">
      <template #head>
        <span class="head">
          <span class="title">{{ t("spanHarnessFields.title") }}</span>
          <Pill>{{ t("spanHarnessFields.summary", { groups: groups.length, fields: fieldCount }) }}</Pill>
        </span>
      </template>
      <div v-if="open" class="groups">
        <Disclosure v-for="group in groups" :key="group.prefix" class="group" :open="openGroups.has(group.prefix)" :toggle-testid="`harness-group-toggle-${group.prefix}`" data-testid="harness-field-group" @toggle="toggleGroup(group.prefix)">
          <template #head>
            <span class="head">
              <span class="mono prefix">{{ group.prefix }}</span>
              <Pill>{{ t("spanHarnessFields.n_fields", { n: group.fields.length }) }}</Pill>
            </span>
          </template>
          <div v-if="openGroups.has(group.prefix)" class="fields">
            <div v-for="field in group.fields" :key="field.key" class="field" :class="{ json: harnessFieldJson(field.value) !== null }">
              <span class="mono muted">{{ field.key }}</span>
              <JsonBlock v-if="harnessFieldJson(field.value) !== null" :value="harnessFieldJson(field.value)" />
              <span v-else class="mono value">{{ field.value }}</span>
            </div>
          </div>
        </Disclosure>
      </div>
    </Disclosure>
  </Card>
</template>

<style scoped>
.harness-fields {
  flex: none;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.title {
  font-size: var(--mt-fs-md);
  font-weight: 700;
}
.prefix {
  font-size: var(--mt-fs-sm);
  font-weight: 600;
  color: var(--mt-accent-text);
}
.groups {
  border-top: 1px solid var(--mt-line);
}
.fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 16px 8px;
}
.field {
  display: grid;
  grid-template-columns: minmax(80px, 160px) 1fr;
  gap: 4px 12px;
  align-items: start;
}
.field.json {
  grid-template-columns: 1fr;
}
.muted {
  color: var(--mt-muted);
}
.value {
  text-align: left;
  word-break: break-word;
}
</style>
