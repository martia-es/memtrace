<script setup lang="ts">
import { computed } from "vue";
import type { Turn } from "@/domain/review-thread";
import { t } from "../i18n";
import MarkdownText from "./MarkdownText.vue";

/**
 * A conversation read like a chat (ADR-048): the user on the right, the assistant on the left, tool calls as quiet
 * one-liners and tool data folded away. `answerLabel` names the reply the viewer is looking at, when there is one.
 * The `steps` slot goes right after the user's last message, where the assistant started working on the reply.
 */
const props = defineProps<{ turns: Turn[]; answerLabel?: string; /** look de chat (vista de negocio): burbujas grandes y avatar del asistente, sin rótulos */ chat?: boolean }>();
const stepsTitle = (turn: Extract<Turn, { kind: "steps" }>): string =>
  turn.actions.length === 1 ? turn.actions[0]! : turn.actions.length ? t("conversationThread.tool_calls", { count: turn.actions.length }) : t("conversationThread.data_retrieved");
const stepsAt = computed(() => props.turns.map((t) => t.kind).lastIndexOf("user") + 1);
</script>

<template>
  <div class="thread" :class="{ chat }" data-testid="thread">
    <template v-for="(turn, i) in turns" :key="i">
      <slot v-if="i === stepsAt" name="steps" />
      <div v-if="turn.kind === 'user'" class="turn user">
        <span class="who">{{ t("conversationThread.user") }}</span>
        <MarkdownText class="bubble" breaks :source="turn.text" />
      </div>
      <div v-else-if="turn.kind === 'action'" class="action" data-testid="turn-action">
        <q-icon name="build_circle" size="16px" />
        <span>{{ turn.summary }}</span>
      </div>
      <details v-else-if="turn.kind === 'steps'" class="data" data-testid="turn-steps">
        <summary>
          <q-icon name="build_circle" size="16px" />
          <span>{{ stepsTitle(turn) }}</span>
          <span class="toggle"><span class="when-closed">{{ t("conversationThread.show") }}</span><span class="when-open">{{ t("conversationThread.hide") }}</span><q-icon name="expand_more" size="18px" class="chev" /></span>
        </summary>
        <p v-for="(action, k) in turn.actions" :key="`a${k}`" class="step">{{ action }}</p>
        <pre v-for="(d, k) in turn.data" :key="`d${k}`">{{ d.source ? `${d.source}\n` : "" }}{{ d.json }}</pre>
      </details>
      <details v-else-if="turn.kind === 'data'" class="data" data-testid="turn-data">
        <summary>
          <q-icon name="dataset" size="16px" />
          <span>Data retrieved{{ turn.source ? ` by ${turn.source}` : "" }}</span>
          <span class="toggle"><span class="when-closed">{{ t("conversationThread.show") }}</span><span class="when-open">{{ t("conversationThread.hide") }}</span><q-icon name="expand_more" size="18px" class="chev" /></span>
        </summary>
        <pre>{{ turn.json }}</pre>
      </details>
      <div v-else-if="turn.kind === 'answer'" class="turn answer" data-testid="turn-answer">
        <span class="who"><q-icon name="rate_review" size="14px" /> {{ answerLabel ?? t("conversationThread.assistant_reply") }}</span>
        <MarkdownText class="bubble" breaks :source="turn.text" />
      </div>
      <div v-else class="turn assistant">
        <span class="who">{{ t("conversationThread.assistant") }}</span>
        <MarkdownText class="bubble" breaks :source="turn.text" />
      </div>
    </template>
    <slot v-if="stepsAt >= turns.length" name="steps" />
    <slot />
  </div>
</template>

<style scoped>
.thread {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.turn {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 82%;
}
.turn .bubble {
  margin: 0;
  padding: 10px 14px;
  line-height: 1.55;
  font-size: var(--mt-fs-md);
  overflow-wrap: anywhere;
  color: var(--mt-ink);
  border: 1px solid var(--mt-line);
  background: var(--mt-card);
  border-radius: var(--mt-radius-lg) var(--mt-radius-lg) var(--mt-radius-lg) 2px;
}
.turn.user {
  align-self: flex-end;
}
.turn.user .who {
  text-align: right;
}
.turn.user .bubble {
  background: var(--mt-soft);
  border-radius: var(--mt-radius-lg) var(--mt-radius-lg) 2px var(--mt-radius-lg);
}
.turn.answer {
  max-width: 90%;
}
.turn.assistant .bubble,
.turn.answer .bubble {
  background: var(--mt-accent-tint);
  border-color: var(--mt-accent-soft);
}
.turn.answer .who {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--mt-accent-text);
}
.who {
  font-size: var(--mt-fs-sm);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--mt-muted);
}
.action {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 82%;
  padding: 8px 12px;
  border: 1px dashed var(--mt-line);
  border-radius: var(--mt-radius-sm);
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
}
.data {
  max-width: 82%;
  padding: 8px 12px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
  background: var(--mt-card);
  font-size: var(--mt-fs-md);
  color: var(--mt-muted);
}
.data summary {
  display: flex;
  align-items: center;
  gap: 6px;
  list-style: none;
  cursor: pointer;
  font-weight: 600;
}
.data summary::-webkit-details-marker {
  display: none;
}
.data .toggle {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 2px;
  font-weight: 700;
  font-size: var(--mt-fs-sm);
  color: var(--mt-accent-text);
}
.data .when-open,
.data[open] .when-closed {
  display: none;
}
.data[open] .when-open {
  display: inline;
}
.chev {
  transition: transform 0.15s;
}
.data[open] .chev {
  transform: rotate(180deg);
}
.data .step {
  margin: 8px 0 0;
  color: var(--mt-ink);
}
.data pre {
  margin: 8px 0 0;
  padding: 8px;
  max-height: 240px;
  overflow: auto;
  border-radius: var(--mt-radius-sm);
  background: var(--mt-soft);
  color: var(--mt-ink);
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
}
.chat {
  gap: 14px;
}
.chat .who {
  display: none;
}
.chat .turn .bubble {
  padding: 14px 20px;
  font-size: var(--mt-fs-read);
  line-height: 1.65;
  border-radius: 4px 18px 18px 18px;
}
.chat .turn.user .bubble {
  background: var(--mt-accent);
  border-color: var(--mt-accent);
  color: var(--mt-accent-ink);
  border-radius: 18px 18px 4px 18px;
}
.chat .turn.assistant,
.chat .turn.answer {
  position: relative;
  max-width: 100%;
  padding-left: 50px;
}
.chat .turn.assistant .bubble,
.chat .turn.answer .bubble {
  background: var(--mt-card);
  border-color: var(--mt-line);
}
.chat .turn.assistant::before,
.chat .turn.answer::before {
  content: "✦";
  position: absolute;
  left: 0;
  top: 0;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--mt-accent-soft);
  color: var(--mt-accent-text);
}
</style>
