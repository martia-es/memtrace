<script setup lang="ts">
/** «+ Add block» al final de cada sección del editor de informes: abre un menú con los tipos de bloque. */
import Button from "./Button.vue";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import { t } from "../i18n";

defineEmits<{ add: [kind: "chart" | "kpi" | "text"] }>();

const KINDS = ["chart", "kpi", "text"] as const;
</script>

<template>
  <Button class="add-block" data-testid="add-block">
    + {{ t("reportAddBlock.add_a_block") }}
    <Menu auto-close anchor="bottom left">
      <MenuItem v-for="kind in KINDS" :key="kind" :data-testid="`add-${kind}`" @click="$emit('add', kind)">
        <span class="name">{{ t(`reportAddBlock.${kind}`) }}</span>
        <span class="hint">{{ t(`reportAddBlock.${kind}_hint`) }}</span>
      </MenuItem>
    </Menu>
  </Button>
</template>

<style scoped>
.add-block { width: 100%; justify-content: center; border-style: dashed; }
.name { min-width: 48px; font-weight: 700; }
.hint { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
</style>
