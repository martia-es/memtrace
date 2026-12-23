<script setup lang="ts">
import { computed } from "vue";
import { conversationTurns } from "@/domain/review-thread";
import { traceThread } from "@/domain/trace-thread";
import ConversationThread from "./ConversationThread.vue";
import ErrorBanner from "./ErrorBanner.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import LoadingState from "./LoadingState.vue";
import { t } from "../i18n";

/** La conversación de una traza leída como un chat, para ver qué se evaluó sin salir de la pantalla (ADR-050). */
const props = defineProps<{ traceId: string; /** ocupa todo el alto disponible en vez de limitarse a 320px */ fill?: boolean }>();

const api = useTraceApi();
const trace = useAsync((signal) => api.getTrace(props.traceId, signal));
void trace.run();
const turns = computed(() => conversationTurns(traceThread(trace.data.value?.roots ?? [])));
</script>

<template>
  <div class="preview" :class="{ fill }" data-testid="trace-preview">
    <ErrorBanner v-if="trace.error.value" :error="trace.error.value" @retry="trace.run()" />
    <LoadingState v-else-if="!trace.data.value" size="sm" />
    <p v-else-if="!turns.length" class="empty">{{ t("traceThreadPreview.this_trace_has_no_content_saved") }}</p>
    <ConversationThread v-else :turns="turns" answer-label="Reply that was reviewed" />
  </div>
</template>

<style scoped>
.preview {
  max-height: 320px;
  overflow: auto;
  margin-bottom: 8px;
  padding: 8px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
  background: var(--mt-card);
}
.preview.fill {
  max-height: none;
  height: 100%;
  margin-bottom: 0;
}
.empty {
  margin: 0;
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
}
</style>
