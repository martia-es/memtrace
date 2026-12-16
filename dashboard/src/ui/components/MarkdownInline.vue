<script setup lang="ts">
import type { Inline } from "@/domain/markdown";

defineProps<{ parts: Inline[] }>();
</script>

<template>
  <template v-for="(part, i) in parts" :key="i">
    <strong v-if="part.type === 'bold'">{{ part.text }}</strong>
    <em v-else-if="part.type === 'italic'">{{ part.text }}</em>
    <code v-else-if="part.type === 'code'">{{ part.text }}</code>
    <br v-else-if="part.type === 'br'" />
    <a v-else-if="part.type === 'link'" :href="part.href" target="_blank" rel="noopener noreferrer">{{ part.text }}</a>
    <template v-else>{{ part.text }}</template>
  </template>
</template>
