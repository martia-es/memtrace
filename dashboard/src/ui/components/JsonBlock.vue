<script setup lang="ts">
import { computed } from "vue";
import { useQuasar } from "quasar";
import Button from "./Button.vue";
import { t } from "../i18n";

const props = defineProps<{ value: unknown }>();
const $q = useQuasar();

const text = computed(() => (typeof props.value === "string" ? props.value : JSON.stringify(props.value, null, 2)));

async function copy() {
  try {
    await navigator.clipboard.writeText(text.value);
    $q.notify({ message: t("jsonBlock.copied"), timeout: 1200, position: "bottom" });
  } catch {
    $q.notify({ message: t("jsonBlock.could_not_copy"), color: "negative", timeout: 1500 });
  }
}
</script>

<template>
  <div class="json-block">
    <Button variant="icon" size="sm" class="copy" :aria-label="t('jsonBlock.copy')" @click="copy"><q-icon name="content_copy" size="16px" /></Button>
    <pre>{{ text }}</pre>
  </div>
</template>

<style scoped>
.json-block {
  position: relative;
  border: 1px solid var(--wf-line);
  border-radius: var(--mt-radius-sm);
  background: var(--code-bg);
}
.copy {
  position: absolute;
  top: 4px;
  right: 4px;
}
pre {
  margin: 0;
  padding: 10px 36px 10px 12px;
  font-size: var(--mt-fs-sm);
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 360px;
  overflow: auto;
}
</style>
