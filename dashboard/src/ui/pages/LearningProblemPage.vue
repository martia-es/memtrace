<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { LessonContentDto } from "@contract";
import Button from "../components/Button.vue";
import Card from "../components/Card.vue";
import CodeBlock from "../components/CodeBlock.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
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
import { ApiError } from "@/application/trace-api";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import { formatPercent } from "@/domain/format";
import { fixSnippet, presentFinding } from "@/domain/mem-finding";
import { formatSettingsTarget } from "../composables/useSettingsModal";
import { t } from "../i18n";

const api = useTraceApi();
const lessonApi = useLessonApi();
const route = useRoute();
const router = useRouter();
const filters = useFilters();
const { can } = usePermissions();
const current = inject(CURRENT_EXPERIMENT, computed(() => null));
const experimentId = computed(() => String(route.params.experimentId));

const patterns = useAsync((signal) => api.getMemPatterns(filters.resolve(), signal));
watch(filters.rangeSig, () => void patterns.run(), { immediate: true });
const finding = computed(() => patterns.data.value?.findings.find((f) => f.findingId === route.params.findingId));
const view = computed(() => (finding.value ? presentFinding(finding.value) : null));

const showRaw = ref(false);
const showCode = ref(false);
const form = ref<{ initial?: Partial<LessonContentDto>; note: string | null } | null>(null);
const drafting = ref(false);
const saving = ref(false);
const noModel = ref(false);
const draftError = ref<string | null>(null);
const saveError = ref<string | null>(null);

async function suggest(): Promise<void> {
  if (!finding.value) return;
  drafting.value = true;
  draftError.value = null;
  try {
    const result = await lessonApi.draft(experimentId.value, { findingId: finding.value.findingId, ...filters.resolve() });
    form.value = { initial: result.draft, note: t("learning.draftedBy", { model: result.model }) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) noModel.value = true;
    else draftError.value = describeApiError(error as Error);
  } finally {
    drafting.value = false;
  }
}

function writeByHand(): void {
  const step = finding.value?.decisiveStep.trim();
  form.value = { initial: { match: step && step !== "chat" && step !== "(sin error)" ? { tools: [step] } : {} }, note: null };
}

async function save(content: LessonContentDto): Promise<void> {
  const f = finding.value;
  if (!f) return;
  saving.value = true;
  saveError.value = null;
  try {
    const created = await lessonApi.propose(experimentId.value, {
      ...content,
      findingId: f.findingId,
      originMetrics: { findingId: f.findingId, failures: f.failures, support: f.support, rule: f.rule.slice(0, 500) },
      evidenceTraceIds: f.exampleTraceIds,
    });
    form.value = null;
    await router.push({ name: "learning-rule", params: { experimentId: experimentId.value, lessonId: created.lesson.id } });
  } catch (error) {
    saveError.value = describeApiError(error as Error);
  } finally {
    saving.value = false;
  }
}

const copied = ref(false);
async function copySnippet(): Promise<void> {
  if (!finding.value) return;
  try {
    await navigator.clipboard.writeText(fixSnippet(finding.value.findingId, finding.value.decisiveStep));
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
  } catch {
    // sin permiso de portapapeles el código sigue visible para seleccionarlo a mano
  }
}

const settingsLink = computed(() =>
  current.value ? { query: { ...route.query, settings: formatSettingsTarget({ scope: "org", id: current.value.organizationId }) } } : null,
);
</script>

<template>
  <div class="page" data-testid="learning-problem-page">
    <PageHeader :crumbs="[{ label: t('nav.learning'), to: { name: 'learning', params: { experimentId } } }, { label: t('learning.problem') }]" :title="t('learning.problem')" />

    <ErrorBanner v-if="patterns.error.value" :error="patterns.error.value" @retry="patterns.run()" />
    <LoadingState v-else-if="patterns.loading.value && !patterns.data.value" size="lg" />
    <EmptyState v-else-if="!finding || !view" variant="page" icon="bar_chart" :title="t('learning.problemGone')" />

    <Card v-else padding="lg" gap="md">
      <div class="pills">
        <Pill :tone="view.infra ? 'neutral' : 'warn'" :dot="true">{{ view.kindLabel }}</Pill>
        <Pill v-if="view.infra" tone="info" outline>{{ t('memPatterns.infraTag') }}</Pill>
      </div>
      <h2 class="headline">{{ view.title }}</h2>
      <p class="muted">{{ view.hint }}</p>
      <p><strong>{{ formatPercent(finding.failureRate) }}</strong> · {{ view.evidence }} · {{ view.liftText }}</p>
      <div class="line">
        <span class="label">{{ t('memPatterns.whenLabel') }}</span>
        <Pill v-for="w in view.when" :key="w">{{ w }}</Pill>
        <span v-if="view.when.length === 0" class="muted">{{ t('memPatterns.whenAlways') }}</span>
      </div>
      <div v-if="view.promptTrend.length > 0" class="line" data-testid="mem-finding-trend">
        <span class="label">{{ t('memPatterns.trendLabel') }}</span>
        <Pill v-for="point in view.promptTrend" :key="point.label">{{ point.label }}: {{ point.value }}</Pill>
        <span class="muted">{{ t('memPatterns.trendUnit') }}</span>
      </div>
      <Button variant="link" size="sm" class="toggle" :aria-expanded="showRaw" @click="showRaw = !showRaw">{{ showRaw ? t('memPatterns.hideRawError') : t('memPatterns.rawError') }}</Button>
      <p v-if="showRaw" class="mono muted">{{ view.rawError }}</p>
      <div class="line">
        <span class="label">{{ t('memPatterns.examples') }}</span>
        <router-link v-for="traceId in finding.exampleTraceIds" :key="traceId" :to="{ name: 'trace', params: { experimentId, traceId } }" class="mono">{{ traceId.slice(0, 10) }}</router-link>
      </div>

      <template v-if="view.canFix">
        <div v-if="can('lesson:review')" class="line">
          <Button variant="primary" :loading="drafting" data-testid="learning-suggest" @click="suggest">{{ t('learning.suggest') }}</Button>
          <Button data-testid="learning-by-hand" @click="writeByHand">{{ t('learning.writeByHand') }}</Button>
        </div>
        <p v-if="noModel" class="muted" data-testid="learning-no-model">
          {{ t('learning.noModel') }}
          <router-link v-if="settingsLink" :to="settingsLink">{{ t('learning.openSettings') }}</router-link>
        </p>
        <p v-if="draftError" class="error" role="alert">{{ draftError }}</p>
        <Button variant="link" size="sm" class="toggle" :aria-expanded="showCode" data-testid="mem-finding-fix" @click="showCode = !showCode">{{ t('learning.useCode') }}</Button>
        <div v-if="showCode" data-testid="mem-finding-snippet">
          <p class="muted">{{ t('memPatterns.fixIntro') }}</p>
          <CodeBlock :code="fixSnippet(finding.findingId, finding.decisiveStep)" lang="python" />
          <Button variant="link" size="sm" @click="copySnippet">{{ copied ? t('memPatterns.copied') : t('memPatterns.copy') }}</Button>
        </div>
      </template>
      <Button v-else-if="view.watchWithAlert" variant="link" size="sm" :to="{ name: 'alerts', params: { experimentId } }">{{ t('memPatterns.watchAlert') }}</Button>
    </Card>

    <LessonFormModal v-if="form" :initial="form.initial" :note="form.note" :saving="saving" :error="saveError" @close="form = null" @save="save" />
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 20px 24px 24px; background: var(--mt-soft-2); overflow: auto; }
.page > * { flex-shrink: 0; }
p { margin: 0; }
.muted { color: var(--mt-muted); }
.toggle { align-self: flex-start; }
.error { color: var(--mt-err); }
.mono { font-family: var(--mt-mono); overflow-wrap: anywhere; }
.pills, .line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.headline { margin: 0; color: var(--mt-ink); font-size: var(--mt-fs-xl); font-weight: 800; }
.label { color: var(--mt-muted); font-size: var(--mt-fs-sm); font-weight: 700; text-transform: uppercase; }
</style>
