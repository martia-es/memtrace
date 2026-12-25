<script setup lang="ts">
import { computed } from "vue";
import { ApiError } from "@/application/trace-api";
import { conversationTurns, copiedTurns } from "@/domain/review-thread";
import { traceThread } from "@/domain/trace-thread";
import ConversationThread from "./ConversationThread.vue";
import ErrorBanner from "./ErrorBanner.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import LoadingState from "./LoadingState.vue";
import { t } from "../i18n";

/**
 * La conversación de una traza leída como un chat, para ver qué se evaluó sin salir de la pantalla (ADR-050). Desde una
 * cola (`item`), si la traza ya caducó se lee la copia que guardó la cola (ADR-084).
 */
const props = defineProps<{ traceId: string; item?: { queueId: string; id: string }; /** ocupa todo el alto disponible en vez de limitarse a 320px */ fill?: boolean }>();
const emit = defineEmits<{ gone: [] }>();

const api = useTraceApi();
const trace = useAsync((signal) => api.getTrace(props.traceId, signal));
const copy = useAsync((signal) => api.getQueueItemConversation(props.item!.queueId, props.item!.id, signal));
const gone = computed(() => !!props.item && trace.error.value instanceof ApiError && trace.error.value.status === 404);
void trace.run().then(() => {
  if (!gone.value) return;
  emit("gone");
  return copy.run();
});
const turns = computed(() => (gone.value ? copiedTurns(copy.data.value?.messages ?? []) : conversationTurns(traceThread(trace.data.value?.roots ?? []))));
const loaded = computed(() => (gone.value ? copy.data.value : trace.data.value));
const error = computed(() => (gone.value ? copy.error.value : trace.error.value));
</script>

<template>
  <div class="preview" :class="{ fill }" data-testid="trace-preview">
    <ErrorBanner v-if="error" :error="error" @retry="gone ? copy.run() : trace.run()" />
    <LoadingState v-else-if="!loaded" size="sm" />
    <p v-else-if="gone && !turns.length" class="empty" data-testid="conversation-expired">{{ t("traceThreadPreview.conversation_expired") }}</p>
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
