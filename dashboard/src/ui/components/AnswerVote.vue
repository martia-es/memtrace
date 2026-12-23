<script setup lang="ts">
import { ref, watch } from "vue";
import { PhThumbsDown, PhThumbsUp } from "@phosphor-icons/vue";
import { describeApiError } from "@/application/describe-api-error";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Card from "./Card.vue";
import TextInput from "./TextInput.vue";
import { t } from "../i18n";

/** «¿Fue una buena respuesta?»: el 👍/👎 de la persona de la sesión (ADR-062). Con «No», un motivo opcional. */
const props = defineProps<{ traceId: string }>();

const api = useTraceApi();
const identity = useIdentityApi();
const rating = ref<1 | -1 | null>(null);
const comment = ref("");
const asking = ref(false);
const saving = ref(false);
const problem = ref<string | null>(null);

async function load() {
  rating.value = null;
  comment.value = "";
  asking.value = false;
  problem.value = null;
  const [feedback, me] = await Promise.all([api.getTraceFeedback(props.traceId), identity.getMe()]).catch(() => [null, null] as const);
  const mine = me ? feedback?.votes.find((v) => v.spanId === null && v.endUserId === `memtrace-user:${me.id}`) : undefined;
  if (!mine) return;
  rating.value = mine.rating;
  comment.value = mine.comment ?? "";
}
watch(() => props.traceId, () => void load(), { immediate: true });

async function send(next: 1 | -1, reason: string | null) {
  const previous = rating.value;
  rating.value = next;
  saving.value = true;
  problem.value = null;
  try {
    await api.submitTraceFeedback(props.traceId, { rating: next, comment: reason });
    return true;
  } catch (error) {
    rating.value = previous;
    problem.value = describeApiError(error as Error);
    return false;
  } finally {
    saving.value = false;
  }
}

async function yes() {
  asking.value = false;
  await send(1, null);
}
async function no() {
  if (await send(-1, comment.value.trim() || null)) asking.value = true;
}
async function saveReason() {
  if (await send(-1, comment.value.trim() || null)) asking.value = false;
}
</script>

<template>
  <Card as="section" padding="none" block class="vote" data-testid="answer-vote">
    <div class="line">
      <b>{{ t("answerVote.was_it_good") }}</b>
      <Button size="sm" class="yes" :class="{ on: rating === 1 }" :aria-pressed="rating === 1" :disabled="saving" data-testid="vote-yes" @click="yes"><PhThumbsUp :size="16" :weight="rating === 1 ? 'fill' : 'regular'" aria-hidden="true" />{{ t("answerVote.yes") }}</Button>
      <Button size="sm" class="no" :class="{ on: rating === -1 }" :aria-pressed="rating === -1" :disabled="saving" data-testid="vote-no" @click="no"><PhThumbsDown :size="16" :weight="rating === -1 ? 'fill' : 'regular'" aria-hidden="true" />{{ t("answerVote.no") }}</Button>
    </div>
    <form v-if="asking" class="reason" @submit.prevent="saveReason">
      <TextInput v-model="comment" class="grow" :placeholder="t('answerVote.what_failed')" :aria-label="t('answerVote.what_failed')" maxlength="5000" data-testid="vote-comment" />
      <Button type="submit" variant="primary" size="sm" :disabled="saving" data-testid="vote-comment-save">{{ t("answerVote.save") }}</Button>
    </form>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </Card>
</template>

<style scoped>
.vote { display: flex; flex-direction: column; gap: 10px; padding: 12px 16px; }
.line { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 12px; }
.yes { color: var(--mt-ok-ink); }
.no { color: var(--mt-err-ink); }
.yes.on { background: var(--mt-ok-bg); border-color: var(--mt-ok); }
.no.on { background: var(--mt-err-bg); border-color: var(--mt-err); }
.reason { display: flex; gap: 8px; }
.grow { flex: 1; }
.problem { margin: 0; font-size: var(--mt-fs-md); color: var(--mt-err-ink); text-align: center; }
</style>
