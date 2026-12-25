<script setup lang="ts">
import { computed } from "vue";
import type { AnnotationQueueDetailResponse } from "@contract";
import { judgeVerdict } from "@/domain/agreement";
import { aggregatePillTone } from "@/domain/evaluation";
import { useAsync } from "../../composables/useAsync";
import { useTraceApi } from "../../composables/useTraceApi";
import InterAnnotatorAgreement from "../InterAnnotatorAgreement.vue";
import JudgeHumanAgreement from "../JudgeHumanAgreement.vue";
import Pill from "../Pill.vue";
import SideDrawer from "../SideDrawer.vue";
import QueueProgressBar from "./QueueProgressBar.vue";
import { t } from "../../i18n";

/** Cómo va la cola: progreso, trabajo de cada revisor y cuánto coinciden (ADR-040). */
const props = defineProps<{ queue: AnnotationQueueDetailResponse; hasRunItems: boolean }>();
defineEmits<{ close: [] }>();

const api = useTraceApi();
const judge = useAsync((signal) => api.getJudgeHumanAgreement({ queueId: props.queue.id }, undefined, signal));
if (props.hasRunItems) void judge.run();
const metrics = computed(() => judge.data.value?.metrics ?? []);
const progress = computed(() => props.queue.progress);
const total = computed(() => progress.value.pending + progress.value.completed + progress.value.skipped);
</script>

<template>
  <SideDrawer :title="t('queueDetailModal.summary')" :initial-width="560" @close="$emit('close')">
    <div class="queue-panel" data-testid="queue-summary">
      <p v-if="queue.instructions" class="instructions">{{ queue.instructions }}</p>
      <section>
        <h3>{{ t("queueDetailModal.progress") }}</h3>
        <QueueProgressBar :done="progress.completed" :total="total" :label="t('queueDetailModal.progress')" />
        <p class="muted">{{ t("queueDetailModal.completed_completed_pending_pending_skip", { ...progress }) }}</p>
      </section>
      <section>
        <h3>{{ t("queueDetailModal.progress_by_reviewer") }}</h3>
        <p v-if="!queue.reviewers.length" class="muted">{{ t("queueDetailModal.nobody_has_started_reviewing_yet") }}</p>
        <ul v-else>
          <li v-for="r in queue.reviewers" :key="r.userId" data-testid="reviewer-row">
            <strong>{{ r.name ?? t("queueDetailModal.former_member") }}</strong>
            <span class="muted">{{ t("queueDetailModal.done_done_skipped_skipped_inprogress_in", { done: r.completed, skipped: r.skipped, inProgress: r.inProgress }) }}</span>
          </li>
        </ul>
      </section>
      <section>
        <h3>{{ t("queueDetailModal.agreement_between_reviewers") }}</h3>
        <InterAnnotatorAgreement :queue-id="queue.id" />
      </section>
      <section v-if="metrics.length" data-testid="queue-verdict">
        <h3>{{ t("queueDetailModal.judge_verdict") }}</h3>
        <ul>
          <li v-for="m in metrics" :key="m.name">
            <strong>{{ m.name }}</strong>
            <Pill :tone="aggregatePillTone(judgeVerdict(m.kappa).tone)">{{ judgeVerdict(m.kappa).text }}</Pill>
          </li>
        </ul>
      </section>
      <JudgeHumanAgreement v-if="hasRunItems" :scope="{ queueId: queue.id }" />
    </div>
  </SideDrawer>
</template>

<style scoped src="./queue-panel.css"></style>
