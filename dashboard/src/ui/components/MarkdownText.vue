<script setup lang="ts">
/** Pinta el Markdown básico de `parseMarkdown` con nodos de Vue (sin `v-html`). */
import { computed } from "vue";
import { parseMarkdown } from "@/domain/markdown";
import MarkdownInline from "./MarkdownInline.vue";

const props = defineProps<{ source: string }>();
const blocks = computed(() => parseMarkdown(props.source));
</script>

<template>
  <div class="md">
    <template v-for="(block, i) in blocks" :key="i">
      <component :is="`h${block.level + 3}`" v-if="block.type === 'heading'"><MarkdownInline :parts="block.content" /></component>
      <component :is="block.ordered ? 'ol' : 'ul'" v-else-if="block.type === 'list'">
        <li v-for="(item, j) in block.items" :key="j"><MarkdownInline :parts="item" /></li>
      </component>
      <p v-else><MarkdownInline :parts="block.content" /></p>
    </template>
  </div>
</template>

<style scoped>
.md { font-size: 13px; line-height: 1.55; color: var(--mt-ink); }
.md > * { margin: 0 0 8px; }
.md > :last-child { margin-bottom: 0; }
.md h4, .md h5, .md h6 { font-weight: 700; line-height: 1.3; }
.md h4 { font-size: 16px; }
.md h5 { font-size: 14px; }
.md h6 { font-size: 13px; }
.md ul, .md ol { padding-left: 20px; }
</style>
