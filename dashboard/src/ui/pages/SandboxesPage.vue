<script setup lang="ts">
import type { SandboxDto } from "@contract";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { formatDateTime } from "@/domain/format";
import { formatRelativeTime } from "../i18n/format";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { useTraceApi } from "../composables/useTraceApi";
import Card from "../components/Card.vue";
import DataTable from "../components/DataTable.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import FilterPill from "../components/FilterPill.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Pill from "../components/Pill.vue";
import { t } from "../i18n";

/**
 * Sandboxes que los harnesses reportaron: cuáles hay, en qué estado y qué se hizo en cada uno.
 * El estado es la última señal recibida: MemTrace no ve el contenedor (ADR de harnesses).
 */
const api = useTraceApi();
const route = useRoute();
const router = useRouter();
const f = useFilters();

const harness = ref<string | undefined>(typeof route.query.harness === "string" ? route.query.harness : undefined);
const state = ref<string | undefined>(undefined);
const selectedId = computed(() => (typeof route.query.sandbox === "string" ? route.query.sandbox : null));

const list = useAsync((signal) => api.listSandboxes({ ...f.resolve(), harness: harness.value }, signal));
watch([f.rangeSig, harness], () => void list.run(), { immediate: true });
const known = ref(new Set<string>());
watch(() => list.data.value?.items, (items) => items?.forEach((s) => s.harness && known.value.add(s.harness)), { immediate: true });

const harnessOptions = computed(() => [...known.value].sort().map((value) => ({ label: value, value })));
const stateOptions = computed(() => (["running", "stopped", "no_signal"] as const).map((value) => ({ label: t(`sandboxesPage.state.${value}`), value })));
const items = computed(() => (list.data.value?.items ?? []).filter((s) => !state.value || s.state === state.value));

const TONE = { running: "ok", stopped: "neutral", no_signal: "warn" } as const;
const stateLabel = (s: SandboxDto) => t(`sandboxesPage.state.${s.state}`);

const detail = useAsync((signal) => api.getSandbox(selectedId.value!, f.resolve(), signal));
watch(selectedId, (id) => id && void detail.run(), { immediate: true });
const select = (id: string) => void router.replace({ query: { ...route.query, sandbox: selectedId.value === id ? undefined : id } });
const openConversation = (id: string) => void router.push({ name: "conversation", params: { ...route.params, conversationId: id }, query: f.shared.value });
const clock = (iso: string) => formatDateTime(iso);
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.observe') }, { label: t('sandboxesPage.title') }]" :title="t('sandboxesPage.title')" />

    <div class="toolbar">
      <FilterPill :label="t('sandboxesPage.harness')" :model-value="harness" :options="harnessOptions" data-testid="sandbox-harness-filter" @update:model-value="harness = $event" />
      <FilterPill :label="t('sandboxesPage.state')" :model-value="state" :options="stateOptions" data-testid="sandbox-state-filter" @update:model-value="state = $event" />
    </div>

    <Card padding="none" block class="note" data-testid="state-note">
      <h2>{{ t("sandboxesPage.how_state_works") }}</h2>
      <p class="muted">{{ t("sandboxesPage.how_state_body") }}</p>
    </Card>

    <ErrorBanner v-if="list.error.value" :error="list.error.value" @retry="list.run()" />
    <LoadingState v-else-if="list.loading.value && !list.data.value" size="lg" />
    <EmptyState v-else-if="(list.data.value?.items.length ?? 0) === 0" icon="inventory_2" :title="t('sandboxesPage.empty_title')">{{ t("sandboxesPage.empty_body") }}</EmptyState>
    <EmptyState v-else-if="items.length === 0" icon="search_off" :title="t('sandboxesPage.no_matches')" />

    <div v-else class="cols">
      <Card padding="none" block class="table-card">
        <DataTable sticky nowrap data-testid="sandboxes-table">
          <thead>
            <tr>
              <th>{{ t("sandboxesPage.sandbox") }}</th>
              <th>{{ t("sandboxesPage.harness") }}</th>
              <th>{{ t("sandboxesPage.state") }}</th>
              <th>{{ t("sandboxesPage.last_signal") }}</th>
              <th class="num">{{ t("sandboxesPage.commands") }}</th>
              <th class="num">{{ t("sandboxesPage.denied") }}</th>
              <th>{{ t("sandboxesPage.network") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in items" :key="s.id" tabindex="0" :class="{ selected: s.id === selectedId }" data-testid="sandbox-row" @click="select(s.id)" @keydown.enter="select(s.id)">
              <td>
                <span class="mono strong">{{ s.id }}</span>
                <span v-if="s.taskId" class="muted sub">{{ s.taskId }}</span>
              </td>
              <td>{{ s.harness ?? "–" }}</td>
              <td><Pill :tone="TONE[s.state]" dot data-testid="sandbox-state">{{ stateLabel(s) }}</Pill></td>
              <td class="muted">{{ formatRelativeTime(s.lastSignal, Date.now()) }}</td>
              <td class="num mono">{{ s.commands }}</td>
              <td class="num mono">{{ s.denied || "–" }}</td>
              <td class="mono">{{ s.network ?? "–" }}</td>
            </tr>
          </tbody>
        </DataTable>
      </Card>

      <Card padding="none" block class="detail" data-testid="sandbox-detail">
        <header class="card-head"><h2>{{ t("sandboxesPage.what_was_done") }}</h2></header>
        <p v-if="!selectedId" class="muted pad">{{ t("sandboxesPage.select_one") }}</p>
        <ErrorBanner v-else-if="detail.error.value" :error="detail.error.value" @retry="detail.run()" />
        <LoadingState v-else-if="!detail.data.value" />
        <template v-else>
          <div class="pad meta">
            <span class="mono strong">{{ detail.data.value.id }}</span>
            <span v-if="detail.data.value.image" class="muted">{{ t("sandboxesPage.image") }}: <span class="mono">{{ detail.data.value.image }}</span></span>
            <span class="muted">{{ t("sandboxesPage.first_seen") }}: {{ clock(detail.data.value.firstSeen) }}</span>
            <a v-if="detail.data.value.conversationId" class="link" href="#" @click.prevent="openConversation(detail.data.value.conversationId!)">{{ t("sandboxesPage.open_conversation") }}</a>
          </div>
          <div v-for="a in detail.data.value.activity" :key="a.spanId" class="act" :class="{ failed: a.denied || a.failed }" data-testid="sandbox-activity">
            <span class="mono muted time">{{ clock(a.time) }}</span>
            <span class="what">
              <span class="strong">{{ a.event ? a.name : (a.tool ?? a.name) }}</span>
              <Pill v-if="a.denied" tone="error">{{ t("sandboxesPage.denied_command") }}</Pill>
              <span v-if="a.detail" class="mono muted detail-text">{{ a.detail }}</span>
            </span>
          </div>
          <p v-if="detail.data.value.truncated" class="muted pad">{{ t("sandboxesPage.truncated") }}</p>
        </template>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.page { display: flex; flex-direction: column; gap: 12px; padding: 16px 24px 20px; background: var(--mt-bg); }
.toolbar { display: flex; gap: 10px; flex-wrap: wrap; }
.note { padding: 12px 16px; }
.note h2 { margin: 0 0 4px; font-size: 14px; font-weight: 700; }
.note p { margin: 0; }
.cols { display: grid; grid-template-columns: minmax(0, 3fr) minmax(280px, 2fr); gap: 12px; align-items: start; }
.card-head { padding: 12px 16px; border-bottom: 1px solid var(--mt-line); }
.card-head h2 { margin: 0; font-size: 14px; font-weight: 700; }
.pad { padding: 12px 16px; margin: 0; }
.meta { display: flex; flex-direction: column; gap: 4px; border-bottom: 1px solid var(--mt-line); }
.sub { display: block; font-size: 12px; }
tr.selected td { background: var(--mt-accent-tint); }
tr { cursor: pointer; }
.act { display: flex; gap: 12px; padding: 8px 16px; border-bottom: 1px solid var(--mt-line); }
.act.failed { color: var(--mt-err-ink); }
.time { width: 140px; flex: none; }
.what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.detail-text { word-break: break-all; }
.link { color: var(--mt-accent-text); }
@media (max-width: 1100px) { .cols { grid-template-columns: minmax(0, 1fr); } }
</style>
