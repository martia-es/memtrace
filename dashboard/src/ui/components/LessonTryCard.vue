<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { LessonTestResponse } from "@contract";
import Button from "./Button.vue";
import Card from "./Card.vue";
import Pill from "./Pill.vue";
import Select from "./Select.vue";
import { useAssistantApi } from "../composables/useAssistantApi";
import { useAsync } from "../composables/useAsync";
import { useLessonApi } from "../composables/useLessonApi";
import { describeApiError } from "@/application/describe-api-error";
import { playgroundTargets } from "@/domain/prompt-playground";
import { t } from "../i18n";

/** Probar una regla sin aprobar en el agente real (ADR-071). Las marcas «Sí» / «Sigue mal» no se guardan. */
const props = defineProps<{ experimentId: string; lessonId: string }>();

const lessons = useLessonApi();
const assistants = useAssistantApi();
const cases = useAsync((signal) => lessons.testCases(props.experimentId, props.lessonId, signal));
const card = useAsync((signal) => assistants.getAssistant(props.experimentId, signal));
const targets = computed(() => (card.data.value ? playgroundTargets(card.data.value) : null));
const deploymentId = ref<string | null>(null);
watch(targets, (value) => (deploymentId.value ??= value?.usable[0]?.deployment.id ?? null));
const options = computed(() => (targets.value?.usable ?? []).map((u) => ({ value: u.deployment.id, label: u.label })));

interface Run { result: LessonTestResponse | null; error: string | null; fixed: boolean | null }
const runs = ref<Record<string, Run>>({});
const running = ref(false);
watch(() => props.lessonId, () => {
  runs.value = {};
  void cases.run();
  void card.run();
}, { immediate: true });

/** Una a una: cada una ejecuta el agente de verdad. */
async function run(): Promise<void> {
  if (!deploymentId.value) return;
  running.value = true;
  runs.value = {};
  for (const item of cases.data.value ?? []) {
    try {
      const result = await lessons.test(props.experimentId, props.lessonId, { deploymentId: deploymentId.value, traceId: item.traceId });
      runs.value = { ...runs.value, [item.traceId]: { result, error: null, fixed: null } };
    } catch (error) {
      runs.value = { ...runs.value, [item.traceId]: { result: null, error: describeApiError(error as Error), fixed: null } };
    }
  }
  running.value = false;
}
function mark(traceId: string, fixed: boolean): void {
  runs.value = { ...runs.value, [traceId]: { ...runs.value[traceId]!, fixed } };
}
const reviewed = computed(() => Object.values(runs.value).filter((r) => r.fixed !== null));
const fixedCount = computed(() => reviewed.value.filter((r) => r.fixed).length);
</script>

<template>
  <Card v-if="(cases.data.value?.length ?? 0) > 0" padding="lg" gap="md" data-testid="lesson-try">
    <h3>{{ t('lessonTry.title') }}</h3>
    <p class="muted">{{ t('lessonTry.hint', { count: cases.data.value!.length }) }}</p>
    <p v-if="targets?.unavailable" class="muted">{{ targets.unavailable }}</p>
    <div v-else class="line">
      <Select v-model="deploymentId" :options="options" :aria-label="t('lessonTry.where')" />
      <Button :loading="running" :disabled="!deploymentId" data-testid="lesson-try-run" @click="run">{{ t('lessonTry.run') }}</Button>
    </div>
    <p v-if="reviewed.length > 0" class="muted" data-testid="lesson-try-score">{{ t('lessonTry.score', { fixed: fixedCount, reviewed: reviewed.length }) }}</p>

    <div v-for="item in cases.data.value" :key="item.traceId" class="case" data-testid="lesson-try-case">
      <p class="question">«{{ item.question }}»</p>
      <div class="columns">
        <div><p class="label">{{ t('lessonTry.before') }}</p><p class="reply">{{ item.answer }}</p></div>
        <div v-if="runs[item.traceId]">
          <p class="label">{{ t('lessonTry.after') }}</p>
          <p v-if="runs[item.traceId]!.error" class="error" role="alert">{{ runs[item.traceId]!.error }}</p>
          <p v-else class="reply">{{ runs[item.traceId]!.result!.reply }}</p>
        </div>
      </div>
      <template v-if="runs[item.traceId]?.result">
        <p v-if="!runs[item.traceId]!.result!.applied" class="error" role="alert">{{ t('lessonTry.notApplied') }}</p>
        <div v-else class="line">
          <span class="muted">{{ t('lessonTry.fixed') }}</span>
          <Button size="sm" :variant="runs[item.traceId]!.fixed === true ? 'primary' : undefined" :aria-pressed="runs[item.traceId]!.fixed === true" @click="mark(item.traceId, true)">{{ t('lessonTry.yes') }}</Button>
          <Button size="sm" :variant="runs[item.traceId]!.fixed === false ? 'primary' : undefined" :aria-pressed="runs[item.traceId]!.fixed === false" @click="mark(item.traceId, false)">{{ t('lessonTry.no') }}</Button>
          <Pill v-if="runs[item.traceId]!.fixed !== null" :tone="runs[item.traceId]!.fixed ? 'ok' : 'error'">{{ runs[item.traceId]!.fixed ? t('lessonTry.yes') : t('lessonTry.no') }}</Pill>
        </div>
      </template>
    </div>
  </Card>
</template>

<style scoped>
p, h3 { margin: 0; }
h3 { font-size: var(--mt-fs-lg); }
.muted { color: var(--mt-muted); }
.error { color: var(--mt-err); }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.case { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid var(--mt-line-2); }
.question { font-weight: 600; color: var(--mt-ink); }
.columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.label { font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-muted); }
.reply { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
