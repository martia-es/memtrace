<script setup lang="ts">
import type { ConversationStep } from "@/domain/conversation-steps";
import Pill from "./Pill.vue";
import DocumentCard from "./DocumentCard.vue";
import { t, tp } from "../i18n";

/**
 * How a reply was built, step by step, for a business reader: guardrails passed, passages retrieved and tools called,
 * without model, tokens, cost or timings (those live in the Technical view).
 */
defineProps<{ steps: ConversationStep[] }>();
const ICON: Record<ConversationStep["kind"], string> = { guardrails: "verified_user", retrieval: "search", tool: "build", reply: "auto_awesome" };
const title = (s: ConversationStep): string => {
  if (s.kind === "guardrails") return s.failed ? t("conversationSteps.blocked_the_message") : t("conversationSteps.checked_the_message");
  if (s.kind === "retrieval") return t("conversationSteps.searched_the_knowledge_base");
  if (s.kind === "tool") return t("conversationSteps.called_name", { name: s.label });
  return t("conversationSteps.wrote_the_reply");
};
const detail = (s: ConversationStep): string => {
  if (s.kind === "retrieval") return s.chunks.length ? tp("conversationSteps.passages", s.chunks.length) : t("conversationSteps.no_passages_saved_for_this_search");
  return s.failed ? (s.error ?? "") : "";
};
const pct = (score: number) => Math.round(Math.min(Math.max(score, 0), 1) * 100);
</script>

<template>
  <section class="steps" :aria-label="t('conversationSteps.how_the_answer_was_built')" data-testid="conversation-steps">
    <ol class="list">
      <li v-for="(s, i) in steps" :key="s.spanId" class="step" :class="[`kind-${s.kind}`, { failed: s.failed }]" data-testid="conversation-step">
        <div class="rail">
          <span class="dot"><q-icon :name="s.failed ? 'error_outline' : ICON[s.kind]" size="15px" /></span>
          <span v-if="i < steps.length - 1" class="line" />
        </div>
        <div class="card">
          <div class="head">
            <span class="title">{{ title(s) }}</span>
            <Pill v-if="s.kind === 'tool'" :tone="s.failed ? 'error' : 'ok'">{{ s.failed ? t("conversationSteps.failed") : t("conversationSteps.ok") }}</Pill>
            <span class="detail" :class="{ err: s.failed }">{{ detail(s) }}</span>
          </div>

          <div class="content">
            <template v-if="s.kind === 'guardrails'">
              <ul class="checks">
                <li v-for="c in s.checks" :key="c.spanId" :class="{ bad: c.failed }"><q-icon :name="c.failed ? 'close' : 'check'" size="14px" />{{ c.name }}</li>
              </ul>
            </template>

            <template v-else-if="s.kind === 'retrieval'">
              <p v-if="s.query" class="query">{{ t("conversationSteps.query") }} <code>{{ s.query }}</code></p>
              <ul v-if="s.chunks.length" class="chunks">
                <li v-for="c in s.chunks" :key="c.rank" data-testid="step-chunk"><DocumentCard :doc="c" /></li>
              </ul>
              <p v-else class="muted">{{ t("conversationSteps.the_passages_are_saved_when_content") }}<code>MEMTRACE_CAPTURE_CONTENT=true</code>).</p>
            </template>

            <template v-else-if="s.kind === 'tool'">
              <div class="pair">
                <div>
                  <span class="cap">{{ t("conversationSteps.what_it_asked") }}</span>
                  <dl v-if="s.asked.length" class="kv"><template v-for="f in s.asked" :key="f.key"><dt>{{ f.key }}</dt><dd>{{ f.value }}</dd></template></dl>
                  <p v-else class="muted">{{ t("conversationSteps.nothing_saved") }}</p>
                </div>
                <div>
                  <span class="cap">{{ s.failed ? t("conversationSteps.what_went_wrong") : t("conversationSteps.what_it_returned") }}</span>
                  <p v-if="s.failed" class="err-text">{{ s.error }}</p>
                  <dl v-else-if="s.returned.length" class="kv"><template v-for="f in s.returned" :key="f.key"><dt>{{ f.key }}</dt><dd>{{ f.value }}</dd></template></dl>
                  <p v-else-if="s.returnedText" class="plain">{{ s.returnedText }}</p>
                  <p v-else class="muted">{{ t("conversationSteps.nothing_saved") }}</p>
                </div>
              </div>
            </template>

            <p v-else-if="s.failed" class="err-text">{{ s.error }}</p>
          </div>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-left: 50px;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.step {
  display: flex;
  gap: 12px;
}
.rail {
  width: 28px;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.dot {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--mt-accent-soft);
  color: var(--mt-accent-text);
}
.kind-guardrails .dot {
  background: var(--mt-ok-bg);
  color: var(--mt-ok-ink);
}
.kind-tool .dot {
  background: var(--mt-highlight-soft);
  color: var(--mt-highlight-ink);
}
.kind-reply .dot {
  background: var(--mt-accent);
  color: var(--mt-accent-ink);
}
.step.failed .dot {
  background: var(--mt-err-bg);
  color: var(--mt-err-ink);
}
.line {
  flex: 1;
  width: 2px;
  margin: 3px 0;
  background: var(--mt-line);
}
.card {
  flex: 1;
  min-width: 0;
  margin-bottom: 10px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  overflow: hidden;
}
.step.failed .card {
  border-color: var(--mt-err);
}
.head {
  width: 100%;
  min-height: 40px;
  box-sizing: border-box;
  padding: 0 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  border: 0;
  background: transparent;
  color: var(--mt-ink);
  font: inherit;
}
.title {
  font-weight: 700;
  white-space: nowrap;
}
.detail {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--mt-muted);
}
.detail.err {
  color: var(--mt-err-ink);
}
.content {
  padding: 4px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px solid var(--mt-line-2);
}
.query {
  margin: 8px 0 0;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.query code {
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
  color: var(--mt-ink);
}
.checks {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}
.checks li {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--mt-ok-ink);
  font-weight: 600;
}
.checks li.bad {
  color: var(--mt-err-ink);
}
.chunks {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding-top: 8px;
}
.cap {
  display: block;
  margin-bottom: 4px;
  font-size: var(--mt-fs-sm);
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--mt-muted);
}
.kv {
  margin: 0;
  display: grid;
  grid-template-columns: minmax(80px, max-content) minmax(0, 1fr);
  column-gap: 14px;
}
.kv dt,
.kv dd {
  margin: 0;
  padding: 5px 0;
  border-bottom: 1px solid var(--mt-line-2);
  overflow-wrap: anywhere;
}
.kv dt {
  color: var(--mt-muted);
  text-transform: capitalize;
}
.kv dd {
  font-weight: 700;
}
.plain,
.err-text,
.muted {
  margin: 0;
  font-size: var(--mt-fs-md);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.muted {
  color: var(--mt-muted);
}
.err-text {
  color: var(--mt-err-ink);
}
@media (max-width: 800px) {
  .pair,
  .chunk {
    grid-template-columns: minmax(0, 1fr);
  }
  .score {
    align-items: stretch;
  }
}
</style>
