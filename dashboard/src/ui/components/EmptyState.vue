<script setup lang="ts">
defineProps<{ icon: string; title: string }>();
</script>

<template>
  <div class="mt-empty martia-empty martia-empty--compact">
    <span class="martia-empty__icon"><q-icon :name="icon" size="28px" /></span>
    <h3 class="martia-empty__title">{{ title }}</h3>
    <p class="martia-empty__body"><slot /></p>
  </div>
</template>

<style scoped>
.mt-empty.martia-empty { border: 0; background: none; padding: 32px 24px; }
</style>
