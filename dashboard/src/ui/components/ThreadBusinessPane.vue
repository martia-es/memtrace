<script setup lang="ts">
import { computed } from "vue";
import type { TraceDetailResponse } from "@contract";
import { formatCostUsd, formatDateTime, formatDuration } from "@/domain/format";
import { businessThread, type DrawerDetail } from "@/domain/thread-drawer";
import ConversationSteps from "./ConversationSteps.vue";
import ConversationThread from "./ConversationThread.vue";
import Button from "./Button.vue";
import Card from "./Card.vue";
import Pill from "./Pill.vue";
import { t } from "../i18n";

/**
 * Vista de negocio del panel: la conversación leída como un chat, sin ids ni JSON. Con un solo thread es ese chat; con
 * varios, todos seguidos y separados por una cabecera. En «Full» añade cómo se construyó cada respuesta.
 */
const props = defineProps<{ turns: TraceDetailResponse[]; detail: DrawerDetail; multi: boolean }>();
const emit = defineEmits<{ "open-trace": [traceId: string] }>();

const threads = computed(() => props.turns.map((turn, i) => ({ turn, n: i + 1, ...businessThread(turn.roots, props.detail) })));
</script>

<template>
  <div class="business" data-testid="thread-business">
    <Card v-for="th in threads" :key="th.turn.traceId" as="section" padding="none" block class="thread" :data-testid="`thread-${th.n}`">
      <header v-if="multi" class="thread-head">
        <span class="eyebrow">{{ t("threadDrawer.thread_n", { n: th.n }) }}</span>
        <span class="muted">{{ formatDateTime(th.turn.startTime) }} · {{ formatDuration(th.turn.durationMs) }}<template v-if="th.turn.totalCostUsd"> · {{ formatCostUsd(th.turn.totalCostUsd) }}</template></span>
        <Pill :tone="th.turn.status === 'error' ? 'error' : 'ok'">{{ th.turn.status === "error" ? t("threadDrawer.failed") : t("threadDrawer.ok") }}</Pill>
        <span class="grow" />
        <Button variant="link" size="sm" @click="emit('open-trace', th.turn.traceId)">{{ t("threadDrawer.open_trace") }}</Button>
      </header>
      <div class="body">
        <p v-if="!th.turns.length" class="muted">{{ t("threadDrawer.no_content") }}</p>
        <ConversationThread v-else :turns="th.turns">
          <template #steps>
            <ConversationSteps v-if="th.steps.length" :steps="th.steps" :can-open-trace="false" />
          </template>
        </ConversationThread>
      </div>
    </Card>
  </div>
</template>

<style scoped>
.business {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 18px;
  background: var(--mt-bg);
}
.thread {
  box-sizing: border-box;
  flex-shrink: 0;
}
.thread-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--mt-line);
  background: var(--mt-bg-raised, var(--mt-bg));
  white-space: nowrap;
}
.eyebrow {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--mt-accent-text);
}
.grow {
  flex: 1;
}
.body {
  padding: 12px 14px;
}
.muted {
  margin: 0;
  padding: 12px 0;
  text-align: center;
  color: var(--mt-muted);
  font-size: 12.5px;
}
</style>
