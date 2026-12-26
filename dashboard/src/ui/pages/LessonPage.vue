<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import type { LessonContentDto, LessonStatusDto } from "@contract";
import Button from "../components/Button.vue";
import Card from "../components/Card.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import LessonEffectCard from "../components/LessonEffectCard.vue";
import LessonFormModal from "../components/LessonFormModal.vue";
import LessonTryCard from "../components/LessonTryCard.vue";
import LoadingState from "../components/LoadingState.vue";
import Modal from "../components/Modal.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import SegmentedControl from "../components/SegmentedControl.vue";
import { useAsync } from "../composables/useAsync";
import { useLessonApi } from "../composables/useLessonApi";
import { usePermissions } from "../composables/usePermissions";
import { describeApiError } from "@/application/describe-api-error";
import { formatDateTime } from "@/domain/format";
import { ENV_ORDER } from "@/domain/prompt-release";
import { t } from "../i18n";

const api = useLessonApi();
const route = useRoute();
const { can } = usePermissions();
const experimentId = computed(() => String(route.params.experimentId));
const lessonId = computed(() => String(route.params.lessonId));
const detail = useAsync((signal) => api.get(experimentId.value, lessonId.value, signal));
const effects = useAsync((signal) => api.effects(experimentId.value, signal));
watch(lessonId, () => {
  void detail.run();
  void effects.run();
}, { immediate: true });
const ownEffects = computed(() => (effects.data.value ?? []).filter((e) => e.lessonId === lessonId.value));

const summary = computed(() => detail.data.value?.summary);
const status = computed(() => summary.value?.lesson.status);
const environments = computed(() => summary.value?.environments ?? []);
const events = computed(() => [...(detail.data.value?.events ?? [])].reverse());

const busy = ref(false);
const actionError = ref<string | null>(null);
/** Ejecuta un cambio y recarga siempre: si falla a mitad, la pantalla enseña dónde se quedó. */
async function act(change: () => Promise<unknown>): Promise<boolean> {
  busy.value = true;
  actionError.value = null;
  try {
    await change();
    return true;
  } catch (error) {
    actionError.value = describeApiError(error as Error);
    return false;
  } finally {
    await Promise.all([detail.run(), effects.run()]);
    busy.value = false;
  }
}
const move = (to: LessonStatusDto) => act(() => api.transition(experimentId.value, lessonId.value, to));

const approving = ref(false);
const startIn = ref<string>("dev");
async function approve(): Promise<void> {
  await act(async () => {
    // nada llega a `approved` sin pasar por `reviewed` (ADR-104): un clic hace los dos pasos
    if (status.value === "proposed") await api.transition(experimentId.value, lessonId.value, "reviewed");
    await api.transition(experimentId.value, lessonId.value, "approved");
    await api.activate(experimentId.value, lessonId.value, startIn.value);
  });
  approving.value = false;
}

const toggle = (environment: string) =>
  act(() => (environments.value.includes(environment) ? api.deactivate : api.activate).call(api, experimentId.value, lessonId.value, environment));
const pauseAll = () =>
  act(async () => {
    for (const environment of environments.value) await api.deactivate(experimentId.value, lessonId.value, environment);
  });

const retiring = ref(false);
async function retire(): Promise<void> {
  await move("retired");
  retiring.value = false;
}

const editing = ref(false);
async function saveEdit(content: LessonContentDto): Promise<void> {
  if (await act(() => api.edit(experimentId.value, lessonId.value, content))) editing.value = false;
}

const canReview = computed(() => can("lesson:review"));
const canApprove = computed(() => can("lesson:approve"));
</script>

<template>
  <div class="page" data-testid="lesson-page">
    <PageHeader :crumbs="[{ label: t('nav.learning'), to: { name: 'learning', params: { experimentId } } }, { label: t('learning.formTitle') }]" :title="t('learning.formTitle')" />

    <ErrorBanner v-if="detail.error.value" :error="detail.error.value" @retry="detail.run()" />
    <LoadingState v-else-if="!summary" size="lg" />

    <template v-else>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
      <Card padding="lg" gap="md">
        <div class="line">
          <Pill :tone="status === 'approved' ? 'ok' : 'warn'" :dot="true">{{ t(`learning.status_${summary.lesson.status}`) }}</Pill>
        </div>
        <h2 class="headline">{{ summary.current.title }}</h2>
        <p class="guidance" data-testid="lesson-guidance-text">{{ summary.current.guidance }}</p>
        <p v-if="summary.current.situation" class="muted">{{ t('learning.situation') }}: {{ summary.current.situation }}</p>
        <p v-if="summary.current.failure" class="muted">{{ t('learning.failure') }}: {{ summary.current.failure }}</p>
        <div class="line">
          <Pill v-for="item in [...(summary.current.match.tools ?? []), ...(summary.current.match.errorCategories ?? []), ...(summary.current.match.intents ?? [])]" :key="item" mono>{{ item }}</Pill>
        </div>
        <div class="line">
          <Button v-if="canApprove && (status === 'proposed' || status === 'reviewed')" variant="primary" :disabled="busy" data-testid="lesson-approve" @click="approving = true">{{ t('learning.approve') }}</Button>
          <Button v-if="canReview && status === 'proposed'" :disabled="busy" data-testid="lesson-reviewed" @click="move('reviewed')">{{ t('learning.markReviewed') }}</Button>
          <Button v-if="canReview && status === 'reviewed'" :disabled="busy" @click="move('proposed')">{{ t('learning.sendBack') }}</Button>
          <Button v-if="canReview && (status === 'proposed' || status === 'reviewed')" :disabled="busy" @click="move('dismissed')">{{ t('learning.dismiss') }}</Button>
          <Button v-if="canReview && (status === 'dismissed' || status === 'obsolete')" :disabled="busy" @click="move('proposed')">{{ t('learning.reopen') }}</Button>
          <Button v-if="canReview && status !== 'dismissed' && status !== 'retired'" :disabled="busy" data-testid="lesson-edit" @click="editing = true">{{ t('learning.edit') }}</Button>
          <Button v-if="canApprove && (status === 'approved' || status === 'obsolete')" variant="danger" :disabled="busy" @click="retiring = true">{{ t('learning.retire') }}</Button>
        </div>
      </Card>

      <LessonTryCard v-if="canApprove && (status === 'proposed' || status === 'reviewed')" :experiment-id="experimentId" :lesson-id="lessonId" />

      <LessonEffectCard v-for="effect in ownEffects" :key="effect.environment" :effect="effect" />

      <Card v-if="status === 'approved'" padding="lg" gap="md">
        <h3>{{ t('learning.environments') }}</h3>
        <p class="muted">{{ t('learning.howToUse') }}</p>
        <div v-for="environment in ENV_ORDER" :key="environment" class="line between">
          <span class="line">
            <strong>{{ environment }}</strong>
            <Pill v-if="environments.includes(environment)" tone="ok">{{ t('learning.where', { envs: environment }) }}</Pill>
            <span v-else class="muted">{{ t('learning.nowhere') }}</span>
          </span>
          <Button v-if="canApprove" size="sm" :disabled="busy" :data-testid="`lesson-env-${environment}`" @click="toggle(environment)">
            {{ environments.includes(environment) ? t('learning.turnOff') : t('learning.turnOn') }}
          </Button>
        </div>
        <Button v-if="canApprove && environments.length > 0" variant="link" size="sm" :disabled="busy" @click="pauseAll">{{ t('learning.pauseAll') }}</Button>
      </Card>

      <Card v-if="(detail.data.value?.evidence.length ?? 0) > 0" padding="lg" gap="sm">
        <h3>{{ t('learning.evidence') }}</h3>
        <div class="line">
          <router-link v-for="e in detail.data.value?.evidence" :key="e.traceId" :to="{ name: 'trace', params: { experimentId, traceId: e.traceId } }" class="mono">{{ e.traceId.slice(0, 10) }}</router-link>
        </div>
      </Card>

      <Card padding="lg" gap="sm">
        <h3>{{ t('learning.history') }}</h3>
        <p v-for="event in events" :key="event.id" class="muted">
          {{ formatDateTime(event.at) }} · {{ event.actorLabel }} · {{ t(`learning.event_${event.kind as 'created' | 'version' | 'transition' | 'activate' | 'deactivate'}`) }}
          <template v-if="event.toStatus && event.kind === 'transition'">: {{ t(`learning.status_${event.toStatus}`) }}</template>
          <template v-if="event.environment">: {{ event.environment }}</template>
        </p>
      </Card>
    </template>

    <Modal v-if="approving && summary" :title="t('learning.approveTitle')" @close="approving = false">
      <p class="guidance">{{ summary.current.guidance }}</p>
      <p>{{ t('learning.startIn') }}</p>
      <SegmentedControl v-model="startIn" :options="ENV_ORDER.map((e) => ({ value: e, label: e }))" :aria-label="t('learning.startIn')" />
      <template #footer>
        <Button @click="approving = false">{{ t('learning.cancel') }}</Button>
        <Button variant="primary" :loading="busy" data-testid="lesson-approve-confirm" @click="approve">{{ t('learning.approveStart') }}</Button>
      </template>
    </Modal>

    <Modal v-if="retiring" :title="t('learning.retire')" @close="retiring = false">
      <p>{{ t('learning.retireConfirm') }}</p>
      <template #footer>
        <Button @click="retiring = false">{{ t('learning.cancel') }}</Button>
        <Button variant="danger" :loading="busy" @click="retire">{{ t('learning.retire') }}</Button>
      </template>
    </Modal>

    <LessonFormModal
      v-if="editing && summary"
      :initial="summary.current"
      :warning="status === 'approved' ? t('learning.editWarning') : null"
      :saving="busy"
      :error="actionError"
      @close="editing = false"
      @save="saveEdit"
    />
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 20px 24px 24px; background: var(--mt-soft-2); overflow: auto; }
.page > * { flex-shrink: 0; }
p, h3 { margin: 0; }
.muted { color: var(--mt-muted); }
.error { color: var(--mt-err); }
.mono { font-family: var(--mt-mono); }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.between { justify-content: space-between; }
.headline { margin: 0; color: var(--mt-ink); font-size: var(--mt-fs-xl); font-weight: 800; }
.guidance { color: var(--mt-ink); font-size: var(--mt-fs-lg); }
h3 { font-size: var(--mt-fs-lg); }
</style>
