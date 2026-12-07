<script setup lang="ts">
import { computed } from "vue";
import { describeApiError } from "@/application/describe-api-error";
import { Banner } from "@martia_es/vue";
import Button from "./Button.vue";
import { t } from "../i18n";

const props = defineProps<{ error: Error }>();
defineEmits<{ retry: [] }>();

const message = computed(() => describeApiError(props.error));
</script>

<template>
  <Banner tone="err" class="error-banner">
    {{ message }}
    <template #actions>
      <Button size="sm" class="retry" @click="$emit('retry')">{{ t("errorBanner.retry") }}</Button>
    </template>
  </Banner>
</template>
