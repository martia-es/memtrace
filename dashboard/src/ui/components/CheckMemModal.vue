<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import Button from "./Button.vue";
import ErrorBanner from "./ErrorBanner.vue";
import LoadingState from "./LoadingState.vue";
import Modal from "./Modal.vue";
import Pill from "./Pill.vue";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { usePermissions } from "../composables/usePermissions";
import { formatSettingsTarget } from "../composables/useSettingsModal";
import { useTraceApi } from "../composables/useTraceApi";
import { formatCount, formatDateTime, formatPercent } from "@/domain/format";
import { readinessRows, signalShare, type ReadinessId, type ReadinessState } from "@/domain/mem-readiness";
import { t } from "../i18n";

const DOCS_URL = "https://docs.memtraces.ai/library/mem#tell-mem-how-a-run-ended";

const props = defineProps<{ organizationId?: string }>();
const emit = defineEmits<{ close: [] }>();

const api = useTraceApi();
const route = useRoute();
const filters = useFilters();
const { can } = usePermissions();
const check = useAsync((signal) => api.getMemReadiness(filters.resolve(), signal));
void check.run();

const TONE: Record<ReadinessState, "ok" | "warn" | "error"> = { ok: "ok", warn: "warn", bad: "error" };
const rows = computed(() => (check.data.value ? readinessRows(check.data.value) : []));
const ready = computed(() => rows.value.filter((r) => r.state === "ok").length);

function detail(id: ReadinessId, state: ReadinessState): string {
  const d = check.data.value!;
  if (id === "conversations") return t("checkMem.conversationsDetail", { count: formatCount(d.conversations) });
  if (id === "environment") return d.environments.length > 0 ? t("checkMem.environmentDetail", { envs: d.environments.join(", ") }) : t("checkMem.environmentMissing");
  if (id === "signals") return t("checkMem.signalsDetail", { share: formatPercent(signalShare(d)) });
  if (id === "analysis") return d.lastAnalysisAt ? t("checkMem.analysisDetail", { when: formatDateTime(d.lastAnalysisAt), count: d.problems }) : t("checkMem.analysisMissing");
  return state === "ok" ? t("checkMem.modelDetail") : t("checkMem.modelMissing");
}

const settingsLink = computed(() =>
  props.organizationId && can("org:manage") ? { query: { ...route.query, settings: formatSettingsTarget({ scope: "org", id: props.organizationId, section: "ai-model" }) } } : null,
);
</script>

<template>
  <Modal :title="t('checkMem.title')" medium @close="emit('close')">
    <ErrorBanner v-if="check.error.value" :error="check.error.value" @retry="check.run()" />
    <LoadingState v-else-if="!check.data.value" />
    <template v-else>
      <p class="intro">{{ t('checkMem.intro', { ready, total: rows.length }) }}</p>
      <div v-for="row in rows" :key="row.id" class="row" :data-testid="`check-mem-${row.id}`" :data-state="row.state">
        <Pill :tone="TONE[row.state]" :dot="true">{{ t(`checkMem.state_${row.state}`) }}</Pill>
        <div class="text">
          <p class="name">{{ t(`checkMem.${row.id}`) }}</p>
          <p class="detail">{{ detail(row.id, row.state) }}</p>
        </div>
        <a v-if="row.id === 'signals' && row.state !== 'ok'" class="docs" :href="DOCS_URL" target="_blank" rel="noopener">{{ t('checkMem.sendOutcome') }}</a>
        <Button v-if="row.id === 'model' && row.state !== 'ok' && settingsLink" size="sm" :to="settingsLink" @click="emit('close')">{{ t('checkMem.goToSettings') }}</Button>
      </div>
    </template>
  </Modal>
</template>

<style scoped>
.intro { margin: 0 0 8px; color: var(--mt-muted); }
.row { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--mt-line-2); }
.text { flex: 1; min-width: 0; }
.name { margin: 0 0 2px; font-weight: 600; color: var(--mt-ink); }
.detail { margin: 0; color: var(--mt-muted); }
.docs { flex-shrink: 0; font-weight: 600; color: var(--mt-accent); }
</style>
