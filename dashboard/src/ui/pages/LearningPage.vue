<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { LessonContentDto, LessonSummaryDto } from "@contract";
import Button from "../components/Button.vue";
import Card from "../components/Card.vue";
import CheckMemModal from "../components/CheckMemModal.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import LessonEffectBars from "../components/LessonEffectBars.vue";
import LessonEffectPill from "../components/LessonEffectPill.vue";
import LessonFormModal from "../components/LessonFormModal.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { useLessonApi } from "../composables/useLessonApi";
import { usePermissions } from "../composables/usePermissions";
import { useTraceApi } from "../composables/useTraceApi";
import { describeApiError } from "@/application/describe-api-error";
import { formatCount, formatPercent } from "@/domain/format";
import { worstEffect } from "@/domain/lesson-effect";
import { presentFinding } from "@/domain/mem-finding";
import { t } from "../i18n";
import { CURRENT_EXPERIMENT } from "@/dependency-container";

const api = useTraceApi();
const lessonApi = useLessonApi();
const route = useRoute();
const router = useRouter();
const filters = useFilters();
const { can } = usePermissions();
const experimentId = computed(() => String(route.params.experimentId));

const patterns = useAsync((signal) => api.getMemPatterns(filters.resolve(), signal));
const lessons = useAsync((signal) => lessonApi.list(experimentId.value, signal));
watch(filters.rangeSig, () => void patterns.run(), { immediate: true });
const effects = useAsync((signal) => lessonApi.effects(experimentId.value, signal));
watch(experimentId, () => {
  void lessons.run();
  void effects.run();
}, { immediate: true });
const effectOf = (lessonId: string) => worstEffect(effects.data.value ?? [], lessonId);

const all = computed(() => lessons.data.value ?? []);
const waiting = computed(() => all.value.filter((l) => l.lesson.status === "proposed" || l.lesson.status === "reviewed"));
const rules = computed(() => all.value.filter((l) => !waiting.value.includes(l)));
const ruleOfFinding = (findingId: string): LessonSummaryDto | undefined => all.value.find((l) => l.lesson.originMetrics.findingId === findingId);
const problems = computed(() =>
  (patterns.data.value?.findings ?? []).map((f) => ({ id: f.findingId, rate: f.failureRate, view: presentFinding(f), rule: ruleOfFinding(f.findingId) })),
);

const checking = ref(false);
const current = inject(CURRENT_EXPERIMENT, computed(() => null));
const creating = ref(false);
const saving = ref(false);
const saveError = ref<string | null>(null);
async function create(content: LessonContentDto): Promise<void> {
  saving.value = true;
  saveError.value = null;
  try {
    const created = await lessonApi.propose(experimentId.value, content);
    creating.value = false;
    await router.push({ name: "learning-rule", params: { experimentId: experimentId.value, lessonId: created.lesson.id } });
  } catch (error) {
    saveError.value = describeApiError(error as Error);
  } finally {
    saving.value = false;
  }
}
const ruleLink = (lessonId: string) => ({ name: "learning-rule", params: { experimentId: experimentId.value, lessonId } });
</script>

<template>
  <div class="page" data-testid="learning-page">
    <PageHeader :crumbs="[{ label: t('nav.analytics') }, { label: t('nav.learning') }]" :title="t('nav.learning')">
      <Button size="sm" data-testid="learning-check" @click="checking = true">{{ t('checkMem.title') }}</Button>
      <Button v-if="can('lesson:review')" variant="primary" size="sm" data-testid="learning-new" @click="creating = true">{{ t('learning.newRule') }}</Button>
    </PageHeader>

    <p class="muted notice">{{ t('learning.howToUse') }}</p>
    <ErrorBanner v-if="lessons.error.value" :error="lessons.error.value" @retry="lessons.run()" />

    <Card v-if="waiting.length > 0" padding="none" block>
      <h2 class="head">{{ t('learning.waiting') }}</h2>
      <article v-for="item in waiting" :key="item.lesson.id" class="row" data-testid="learning-waiting">
        <div>
          <p class="strong">{{ item.current.guidance }}</p>
          <Pill tone="warn" :dot="true">{{ t(`learning.status_${item.lesson.status}`) }}</Pill>
        </div>
        <Button variant="primary" size="sm" :to="ruleLink(item.lesson.id)">{{ t('learning.review') }}</Button>
      </article>
    </Card>

    <Card padding="none" block>
      <h2 class="head">
        {{ t('learning.problems') }}
        <span v-if="patterns.data.value?.runAt" class="muted sub">{{ t('learning.problemsFrom', { count: formatCount(patterns.data.value.episodes) }) }}</span>
      </h2>
      <ErrorBanner v-if="patterns.error.value" :error="patterns.error.value!" @retry="patterns.run()" />
      <LoadingState v-else-if="patterns.loading.value && !patterns.data.value" />
      <EmptyState v-else-if="!patterns.data.value?.runAt" icon="bar_chart" :title="t('memPatterns.noRun')" data-testid="learning-no-run">
        {{ t('memPatterns.noRunHint') }}
      </EmptyState>
      <EmptyState v-else-if="problems.length === 0" icon="check" :title="t('memPatterns.noFindings')">{{ t('memPatterns.noFindingsHint') }}</EmptyState>
      <article v-for="p in problems" v-else :key="p.id" class="row" data-testid="learning-problem">
        <div>
          <p class="strong">{{ p.view.title }}</p>
          <p class="muted">{{ formatPercent(p.rate) }} · {{ p.view.evidence }}</p>
        </div>
        <div class="actions">
          <Pill v-if="p.view.infra" tone="info" outline>{{ t('memPatterns.infraTag') }}</Pill>
          <Pill v-if="p.rule" tone="ok">{{ t('learning.hasRule') }}</Pill>
          <Button size="sm" :to="{ name: 'learning-problem', params: { experimentId, findingId: p.id }, query: route.query }">{{ t('learning.seeProblem') }}</Button>
        </div>
      </article>
    </Card>

    <Card padding="none" block>
      <h2 class="head">{{ t('learning.rules') }}</h2>
      <EmptyState v-if="rules.length === 0" icon="check" :title="t('learning.noRules')" />
      <article v-for="item in rules" :key="item.lesson.id" class="row" data-testid="learning-rule">
        <div>
          <p class="strong">{{ item.current.guidance }}</p>
          <p class="muted">{{ item.environments.length > 0 ? t('learning.where', { envs: item.environments.join(', ') }) : t('learning.nowhere') }}</p>
        </div>
        <div class="actions">
          <template v-if="effectOf(item.lesson.id)">
            <LessonEffectBars :effect="effectOf(item.lesson.id)!" />
            <LessonEffectPill :status="effectOf(item.lesson.id)!.status" />
          </template>
          <Pill v-else :tone="item.lesson.status === 'approved' ? 'ok' : 'neutral'">{{ t(`learning.status_${item.lesson.status}`) }}</Pill>
          <Button size="sm" :to="ruleLink(item.lesson.id)">{{ t('learning.open') }}</Button>
        </div>
      </article>
    </Card>

    <CheckMemModal v-if="checking" :organization-id="current?.organizationId" @close="checking = false" />
    <LessonFormModal v-if="creating" :saving="saving" :error="saveError" @close="creating = false" @save="create" />
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 20px 24px 24px; background: var(--mt-soft-2); overflow: auto; }
.page > * { flex-shrink: 0; }
.muted { margin: 0; color: var(--mt-muted); }
.notice { font-size: var(--mt-fs-md); }
.head { margin: 0; padding: 16px 24px; border-bottom: 1px solid var(--mt-line); font-size: var(--mt-fs-lg); font-weight: 700; }
.sub { margin-left: 8px; font-size: var(--mt-fs-md); font-weight: 400; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; border-bottom: 1px solid var(--mt-line-2); }
.row:last-child { border-bottom: 0; }
.strong { margin: 0 0 4px; color: var(--mt-ink); font-weight: 600; }
.actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
</style>
