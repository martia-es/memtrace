<script setup lang="ts">
import type { SandboxActivityDto, SandboxDto } from "@contract";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { formatDateTime } from "@/domain/format";
import { formatRelativeTime } from "../i18n/format";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { useTraceApi } from "../composables/useTraceApi";
import Card from "../components/Card.vue";
import CodeBlock from "../components/CodeBlock.vue";
import DataTable from "../components/DataTable.vue";
import Disclosure from "../components/Disclosure.vue";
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
const LEGEND = ["running", "stopped", "no_signal"] as const;
const noteOpen = ref(false);
/** Sin sandboxes y sin filtro de harness: se enseña la guía en vez de filtros y leyenda. */
const isEmpty = computed(() => !list.error.value && !!list.data.value && list.data.value.items.length === 0 && !harness.value);
const stateLabel = (s: SandboxDto) => t(`sandboxesPage.state.${s.state}`);

const detail = useAsync((signal) => api.getSandbox(selectedId.value!, f.resolve(), signal));
watch(selectedId, (id) => id && void detail.run(), { immediate: true });
const select = (id: string) => void router.replace({ query: { ...route.query, sandbox: selectedId.value === id ? undefined : id } });
const openConversation = (id: string) => void router.push({ name: "conversation", params: { ...route.params, conversationId: id }, query: f.shared.value });
const clock = (iso: string) => formatDateTime(iso);
const hms = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
};

// Cada línea del log: tipo, resumen de una línea, y debajo lo que devolvió (plegado a pocas líneas hasta que se abre).
type Entry = SandboxActivityDto;
const label = (a: Entry) => (a.event ? a.name : (a.tool ?? a.name));
const level = (a: Entry) => (a.denied ? "deny" : a.failed || (a.exitCode ?? 0) !== 0 ? "error" : a.event ? "event" : "info");
/** El resumen de una línea: el comando de bash, o los argumentos en breve. */
function summary(a: Entry): string {
  if (!a.detail) return "";
  try {
    const parsed = JSON.parse(a.detail) as Record<string, unknown>;
    const first = parsed.command ?? parsed.path ?? parsed.file ?? parsed.pattern;
    if (typeof first === "string") return first;
  } catch {
    /* argumentos recortados: se enseñan tal cual */
  }
  return a.detail;
}
const opened = ref(new Set<string>());
const toggle = (id: string) => void (opened.value.has(id) ? opened.value.delete(id) : opened.value.add(id));
const duration = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.observe') }, { label: t('sandboxesPage.title') }]" :title="t('sandboxesPage.title')" />

    <ErrorBanner v-if="list.error.value" :error="list.error.value" @retry="list.run()" />
    <LoadingState v-else-if="list.loading.value && !list.data.value" size="lg" />

    <Card v-else-if="isEmpty" class="guide" data-testid="sandboxes-empty">
      <q-icon name="inventory_2" size="28px" class="guide-icon" />
      <h2 class="guide-title">{{ t("sandboxesPage.empty_title") }}</h2>
      <p class="muted body">{{ t("sandboxesPage.empty_body") }}</p>
      <ul class="states">
        <li v-for="value in LEGEND" :key="value">
          <Pill :tone="TONE[value]" dot>{{ t(`sandboxesPage.state.${value}`) }}</Pill>
          <span class="muted">{{ t(`sandboxesPage.legend.${value}`) }}</span>
        </li>
      </ul>
      <Card class="guide-code"><CodeBlock code="sandbox: container" lang="env" /></Card>
      <Disclosure :open="noteOpen" toggle-testid="state-note-toggle" @toggle="noteOpen = !noteOpen">
        <template #head>{{ t("sandboxesPage.how_state_works") }}</template>
        <p class="muted body" data-testid="state-note">{{ t("sandboxesPage.how_state_body") }}</p>
      </Disclosure>
    </Card>

    <template v-else>
      <div class="toolbar">
        <FilterPill :label="t('sandboxesPage.harness')" :model-value="harness" :options="harnessOptions" data-testid="sandbox-harness-filter" @update:model-value="harness = $event" />
        <FilterPill :label="t('sandboxesPage.state')" :model-value="state" :options="stateOptions" data-testid="sandbox-state-filter" @update:model-value="state = $event" />
      </div>

      <section class="legend" data-testid="state-note">
        <ul class="states">
          <li v-for="value in LEGEND" :key="value">
            <Pill :tone="TONE[value]" dot>{{ t(`sandboxesPage.state.${value}`) }}</Pill>
            <span class="muted">{{ t(`sandboxesPage.legend.${value}`) }}</span>
          </li>
        </ul>
        <Disclosure :open="noteOpen" toggle-testid="state-note-toggle" @toggle="noteOpen = !noteOpen">
          <template #head>{{ t("sandboxesPage.how_state_works") }}</template>
          <p class="muted body">{{ t("sandboxesPage.how_state_body") }}</p>
        </Disclosure>
      </section>

      <EmptyState v-if="items.length === 0" icon="search_off" :title="t('sandboxesPage.no_matches')" />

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
          <div class="log" data-testid="sandbox-log">
            <div v-for="a in detail.data.value.activity" :key="a.spanId" class="line" :class="level(a)" data-testid="sandbox-activity">
              <div class="row" :class="{ clickable: a.result }" :tabindex="a.result ? 0 : undefined" :role="a.result ? 'button' : undefined" @click="a.result && toggle(a.spanId)" @keydown.enter="a.result && toggle(a.spanId)">
                <span class="ts">{{ hms(a.time) }}</span>
                <span class="tag">{{ a.denied ? t("sandboxesPage.denied_command") : label(a) }}</span>
                <span class="msg">{{ summary(a) }}</span>
                <span v-if="a.exitCode !== null && a.exitCode !== 0" class="exit">exit {{ a.exitCode }}</span>
                <span v-if="!a.event" class="dur">{{ duration(a.durationMs) }}</span>
              </div>
              <pre v-if="a.result" class="out" :class="{ open: opened.has(a.spanId) }">{{ a.result }}</pre>
            </div>
          </div>
          <p v-if="detail.data.value.truncated" class="muted pad">{{ t("sandboxesPage.truncated") }}</p>
        </template>
      </Card>
    </div>
    </template>
  </div>
</template>

<style scoped>
.page { box-sizing: border-box; flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; gap: 12px; padding: 16px 24px 20px; background: var(--mt-bg); }
.toolbar { display: flex; gap: 10px; flex-wrap: wrap; }
.legend { display: flex; flex-direction: column; gap: 4px; }
.states { display: flex; flex-wrap: wrap; gap: 8px 28px; margin: 0; padding: 0; list-style: none; font-size: 13px; }
.states li { display: flex; align-items: center; gap: 8px; }
.legend :deep(.mt-fold) { border: 0; width: fit-content; }
.legend :deep(.martia-fold__head) { padding: 4px 0; font-size: 12px; color: var(--mt-accent-text); }
.guide { width: 100%; max-width: 640px; margin: 24px auto 0; display: flex; flex-direction: column; gap: 14px; }
.guide-icon { color: var(--mt-accent-text); }
.guide-title { margin: 0; font-size: 18px; font-weight: 600; }
.guide-code { padding: 10px 14px; }
.body { margin: 0 0 4px; max-width: 760px; font-size: 13px; line-height: 1.5; }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 2fr) minmax(360px, 3fr); gap: 12px; }
.table-card { min-height: 0; overflow: auto; align-self: start; max-height: 100%; }
.detail { min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.log { flex: 1; min-height: 0; overflow: auto; background: var(--mt-code-bg, var(--code-bg)); font-family: var(--mt-mono); font-size: 12px; line-height: 1.55; padding: 6px 0; }
.line { border-left: 3px solid transparent; }
.line.event { border-left-color: var(--mt-accent-text); }
.line.error, .line.deny { border-left-color: var(--mt-err-ink); background: rgba(225, 29, 72, 0.06); }
.row { display: flex; gap: 10px; padding: 2px 12px; align-items: baseline; }
.row.clickable { cursor: pointer; }
.row.clickable:hover { background: var(--wf-hover); }
.ts { color: var(--mt-code-comment); flex: none; }
.tag { flex: none; min-width: 84px; font-weight: 700; color: var(--mt-code-builtin); }
.line.event .tag { color: var(--mt-accent-text); }
.line.error .tag, .line.deny .tag { color: var(--mt-err-ink); }
.msg { flex: 1; min-width: 0; color: var(--mt-code-plain); white-space: pre-wrap; overflow-wrap: anywhere; }
.exit { color: var(--mt-err-ink); font-weight: 700; flex: none; }
.dur { color: var(--mt-code-comment); flex: none; }
.out { margin: 0 12px 4px 112px; max-height: 4.65em; overflow: hidden; color: var(--mt-code-comment); white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; cursor: default; }
.out.open { max-height: none; }
.card-head { padding: 12px 16px; border-bottom: 1px solid var(--mt-line); }
.card-head h2 { margin: 0; font-size: 14px; font-weight: 700; }
.pad { padding: 12px 16px; margin: 0; }
.meta { display: flex; flex-direction: column; gap: 4px; border-bottom: 1px solid var(--mt-line); }
.sub { display: block; font-size: 12px; }
tr.selected td { background: var(--mt-accent-tint); }
tr { cursor: pointer; }
.link { color: var(--mt-accent-text); }
@media (max-width: 1100px) { .cols { grid-template-columns: minmax(0, 1fr); } }
</style>
