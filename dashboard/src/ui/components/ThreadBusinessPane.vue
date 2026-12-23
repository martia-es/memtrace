<script setup lang="ts">
import { computed, ref } from "vue";
import type { TraceDetailResponse } from "@contract";
import { PhCheck, PhWarningCircle } from "@phosphor-icons/vue";
import type { ConversationStep } from "@/domain/conversation-steps";
import { formatDateTime } from "@/domain/format";
import type { Turn } from "@/domain/review-thread";
import { businessThread, stripToolMarkup } from "@/domain/thread-drawer";
import { usePermissions } from "../composables/usePermissions";
import AnswerVote from "./AnswerVote.vue";
import Button from "./Button.vue";
import ConversationSteps from "./ConversationSteps.vue";
import ConversationThread from "./ConversationThread.vue";
import Pill from "./Pill.vue";
import { t } from "../i18n";

/**
 * Vista de negocio del panel: la conversación como un chat en una columna centrada, sin ids, modelos, costes ni JSON.
 * Debajo de cada respuesta, en lenguaje llano, qué se hizo (plegado) y el voto de quien la lee.
 */
const props = defineProps<{ turns: TraceDetailResponse[]; multi: boolean; replies?: Record<string, string> }>();
const { can } = usePermissions();

// si los spans no traen el texto de la respuesta, se usa el de la transcripción de esa traza
const withReply = (turns: Turn[], traceId: string): Turn[] => {
  const reply = stripToolMarkup(props.replies?.[traceId] ?? "");
  if (!reply) return turns;
  const last = turns.length - 1;
  if (turns[last]?.kind === "answer" && !turns[last].text.trim()) return [...turns.slice(0, last), { kind: "answer", text: reply }];
  return turns.some((x) => x.kind === "answer" || x.kind === "message") && turns.at(-1)?.kind !== "user" ? turns : [...turns, { kind: "answer", text: reply }];
};

// la frase de cada paso; escribir la respuesta se da por hecho
const chipsOf = (steps: ConversationStep[]) =>
  steps.flatMap((s) => {
    if (s.kind === "reply") return s.failed ? [{ id: s.spanId, failed: true, text: t("threadBusiness.reply_failed") }] : [];
    const text =
      s.kind === "guardrails"
        ? t(s.failed ? "threadBusiness.message_blocked" : "threadBusiness.message_checked")
        : s.kind === "retrieval"
          ? t("threadBusiness.searched_docs")
          : t("threadBusiness.used_tool", { name: s.label });
    return [{ id: s.spanId, failed: s.failed, text }];
  });

const threads = computed(() =>
  props.turns.map((turn) => {
    const b = businessThread(turn.roots);
    const detailed = b.steps.filter((s) => s.kind !== "reply");
    return { turn, chips: chipsOf(b.steps), steps: detailed, turns: withReply(b.turns, turn.traceId) };
  }),
);

const shown = ref<Set<string>>(new Set());
const toggle = (id: string) => {
  const next = new Set(shown.value);
  if (!next.delete(id)) next.add(id);
  shown.value = next;
};
</script>

<template>
  <div class="business" data-testid="thread-business">
    <div class="column">
      <section v-for="(th, i) in threads" :key="th.turn.traceId" class="thread" :data-testid="`thread-${i + 1}`">
        <p v-if="multi" class="when"><span>{{ formatDateTime(th.turn.startTime) }}</span></p>
        <p v-if="!th.turns.length" class="muted">{{ t("threadDrawer.no_content") }}</p>
        <ConversationThread v-else :turns="th.turns" chat>
          <div v-if="th.chips.length" class="made">
            <Pill v-for="c in th.chips" :key="c.id" :tone="c.failed ? 'error' : 'neutral'" data-testid="made-chip">
              <component :is="c.failed ? PhWarningCircle : PhCheck" :size="13" aria-hidden="true" />{{ c.text }}
            </Pill>
            <Button v-if="th.steps.length" variant="link" size="sm" :aria-expanded="shown.has(th.turn.traceId)" data-testid="made-toggle" @click="toggle(th.turn.traceId)">{{ t(shown.has(th.turn.traceId) ? "threadBusiness.hide_how" : "threadBusiness.show_how") }}</Button>
          </div>
          <ConversationSteps v-if="shown.has(th.turn.traceId)" :steps="th.steps" />
          <AnswerVote v-if="can('annotation:write')" :trace-id="th.turn.traceId" />
        </ConversationThread>
      </section>
    </div>
  </div>
</template>

<style scoped>
.business {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 28px 18px;
  background: var(--mt-bg);
}
.column {
  max-width: 780px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 32px;
}
.when {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 16px;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.when::before,
.when::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--mt-line);
}
.made {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-left: 50px;
}
.muted {
  margin: 0;
  text-align: center;
  color: var(--mt-muted);
}
</style>
