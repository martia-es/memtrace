<script setup lang="ts">
import { SEARCH_SCOPES, type SearchScope } from "@/domain/conversation-filter";
import { t } from "../i18n";
import Button from "./Button.vue";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import TextInput from "./TextInput.vue";

/** Buscador a lo ancho de Conversations: el menú «in …» dice dónde mira y lo explica con un dibujo de la conversación. */
defineProps<{ modelValue: string; scope: SearchScope }>();
defineEmits<{ "update:modelValue": [value: string]; "update:scope": [value: SearchScope] }>();

const TURNS = [{ n: 1, steps: [] }, { n: 2, steps: ["llm", "tool", "llm"] }, { n: 3, steps: [] }];
</script>

<template>
  <div class="search-bar">
    <Button size="sm" class="scope" aria-haspopup="menu" :aria-label="t('conversationsFilter.search_in')" data-testid="search-scope">
      {{ t("conversationsFilter.in_scope", { scope: t(`conversationsFilter.scope_${scope}`) }) }} ▾
      <Menu anchor="bottom left" :offset="[0, 6]" auto-close data-testid="scope-menu">
        <div class="scope-panel">
          <div class="scope-options">
            <MenuItem v-for="s in SEARCH_SCOPES" :key="s" :active="s === scope" :data-testid="`scope-${s}`" @click="$emit('update:scope', s)">
              <span class="option"><b>{{ t(`conversationsFilter.scope_${s}`) }}{{ s === scope ? " ✓" : "" }}</b><span>{{ t(`conversationsFilter.scope_${s}_hint`) }}</span></span>
            </MenuItem>
          </div>
          <div class="diagram" aria-hidden="true">
            <strong>{{ t("conversationsFilter.diagram_title") }}</strong>
            <template v-for="turn in TURNS" :key="turn.n">
              <span class="turn"><b>agent</b> / {{ t("conversationsFilter.diagram_turn", { n: turn.n }) }}</span>
              <span v-for="(step, i) in turn.steps" :key="i" class="step">{{ step }}</span>
            </template>
          </div>
        </div>
      </Menu>
    </Button>
    <TextInput type="search" size="sm" class="input" :model-value="modelValue" :placeholder="t('conversationsPage.search_input_output')" :aria-label="t('conversationsPage.search_input_and_output')" @update:model-value="$emit('update:modelValue', String($event))" />
  </div>
</template>

<style scoped>
.search-bar { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.scope { flex-shrink: 0; }
.input { flex: 1; min-width: 0; }
</style>

<style>
/* El panel del menú vive en <body>: estilo global, acotado por sus clases. */
.scope-panel { display: flex; gap: 8px; padding: 4px; }
.scope-panel .scope-options { display: flex; flex-direction: column; width: 240px; }
.scope-panel .scope-options .mt-menu-item { height: auto; }
.scope-panel .option { display: flex; flex-direction: column; gap: 2px; white-space: normal; }
.scope-panel .option span { font-size: var(--mt-fs-sm); color: var(--mt-muted); font-weight: 400; }
.scope-panel .diagram { display: flex; flex-direction: column; gap: 6px; width: 200px; padding: 10px; border-radius: var(--mt-radius-sm); background: var(--mt-bg); font-size: var(--mt-fs-sm); }
.scope-panel .diagram strong { font-size: var(--mt-fs-sm); letter-spacing: 0.05em; text-transform: uppercase; color: var(--mt-accent-text); }
.scope-panel .turn { padding: 4px 8px; border: 1px solid var(--mt-accent); border-radius: var(--mt-radius-sm); background: var(--mt-accent-tint); }
.scope-panel .step { margin-left: 12px; padding-left: 10px; border-left: 1px solid var(--mt-line); color: var(--mt-muted); }
@media (max-width: 599px) { .scope-panel .diagram { display: none; } }
</style>
