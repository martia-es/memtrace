<script setup lang="ts">
/** Pinta el Markdown básico de `parseMarkdown` con nodos de Vue (sin `v-html`). */
import { computed } from "vue";
import { parseMarkdown } from "@/domain/markdown";
import MarkdownInline from "./MarkdownInline.vue";

const props = defineProps<{ source: string; breaks?: boolean }>();
const blocks = computed(() => parseMarkdown(props.source, { breaks: props.breaks }));
</script>

<template>
  <div class="markdown">
    <template v-for="(block, i) in blocks" :key="i">
      <component :is="`h${block.level + 3}`" v-if="block.type === 'heading'"><MarkdownInline :parts="block.content" /></component>
      <component :is="block.ordered ? 'ol' : 'ul'" v-else-if="block.type === 'list'">
        <li v-for="(item, j) in block.items" :key="j"><MarkdownInline :parts="item" /></li>
      </component>
      <blockquote v-else-if="block.type === 'quote'"><MarkdownInline :parts="block.content" /></blockquote>
      <pre v-else-if="block.type === 'code'"><code>{{ block.text }}</code></pre>
      <div v-else-if="block.type === 'table'" class="table-scroll">
        <table>
          <thead><tr><th v-for="(cell, j) in block.header" :key="j"><MarkdownInline :parts="cell" /></th></tr></thead>
          <tbody>
            <tr v-for="(row, r) in block.rows" :key="r"><td v-for="(cell, j) in row" :key="j"><MarkdownInline :parts="cell" /></td></tr>
          </tbody>
        </table>
      </div>
      <p v-else><MarkdownInline :parts="block.content" /></p>
    </template>
  </div>
</template>

<style scoped>
.markdown { font-size: var(--mt-fs-md); line-height: 1.55; color: var(--mt-ink); }
.markdown > * { margin: 0 0 8px; }
.markdown > :last-child { margin-bottom: 0; }
.markdown h4, .markdown h5, .markdown h6 { font-weight: 700; line-height: 1.3; }
.markdown h4 { font-size: var(--mt-fs-lg); }
.markdown h5 { font-size: var(--mt-fs-md); }
.markdown h6 { font-size: var(--mt-fs-md); }
.markdown ul, .markdown ol { padding-left: 20px; }
.markdown code { font-family: var(--mt-mono, ui-monospace, monospace); font-size: var(--mt-fs-sm); background: var(--mt-soft); border-radius: 4px; padding: 1px 4px; }
.markdown pre { background: var(--mt-soft); border: 1px solid var(--mt-line); border-radius: var(--mt-radius); padding: 8px 10px; overflow-x: auto; white-space: pre; }
.markdown pre code { background: none; padding: 0; }
.markdown blockquote { border-left: 3px solid var(--mt-line); padding-left: 10px; color: var(--mt-muted, var(--mt-ink)); }
.markdown .table-scroll { overflow-x: auto; }
.markdown table { border-collapse: collapse; font-size: var(--mt-fs-md); }
.markdown th, .markdown td { border: 1px solid var(--mt-line); padding: 4px 8px; text-align: left; }
.markdown th { background: var(--mt-soft); font-weight: 700; }
</style>
