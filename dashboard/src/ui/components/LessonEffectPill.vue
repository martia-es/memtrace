<script setup lang="ts">
import type { LessonEffectDto } from "@contract";
import { t } from "../i18n";
import Pill from "./Pill.vue";

defineProps<{ status: LessonEffectDto["status"] }>();
const TONE = { working: "ok", not_working: "warn", measuring: "neutral", unmeasured: "neutral" } as const;
</script>

<template>
  <Pill :tone="TONE[status]" :dot="true" data-testid="lesson-effect-status">{{ t(`learning.effect.status_${status}`) }}</Pill>
</template>
