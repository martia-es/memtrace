<script setup lang="ts">
import type { SandboxActivityDto, SandboxDto } from "@contract";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { formatDateTime } from "@/domain/format";
import { formatRelativeTime } from "../i18n/format";
import { useAsync } from "../composables/useAsync";
import { useFilters } from "../composables/useFilters";
import { useTraceApi } from "../composables/useTraceApi";
import Card from "../components/Card.vue";
import CodeBlock from "../components/CodeBlock.vue";
import Disclosure from "../components/Disclosure.vue";
import EmptyState from "../components/EmptyState.vue";
import ErrorBanner from "../components/ErrorBanner.vue";
import FilterPill from "../components/FilterPill.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import Button from "../components/Button.vue";
import Pagination from "../components/Pagination.vue";
import SegmentedControl from "../components/SegmentedControl.vue";
import Select from "../components/Select.vue";
import Switch from "../components/Switch.vue";
import TextInput from "../components/TextInput.vue";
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
const state = ref<"all" | SandboxDto["state"]>("all");
const search = ref("");
const term = ref("");
const deniedOnly = ref(false);
const sort = ref<"recent" | "commands" | "denied">("recent");
const page = ref(1);

// la búsqueda espera a que se deje de escribir; cualquier filtro vuelve a la primera página
let typing: ReturnType<typeof setTimeout> | undefined;
watch(search, (value) => {
  clearTimeout(typing);
  typing = setTimeout(() => (term.value = value.trim()), 300);
});
onBeforeUnmount(() => clearTimeout(typing));

const list = useAsync((signal) => api.listSandboxes({
  ...f.resolve(), harness: harness.value, search: term.value || undefined, state: state.value === "all" ? undefined : state.value,
  denied: deniedOnly.value || undefined, sort: sort.value, page: page.value,
}, signal));
watch([f.rangeSig, harness, term, state, deniedOnly, sort], () => {
  if (page.value !== 1) page.value = 1;
  else void list.run();
}, { immediate: true });
watch(page, () => void list.run());

const items = computed(() => list.data.value?.items ?? []);
const counts = computed(() => list.data.value?.counts ?? { all: 0, running: 0, stopped: 0, no_signal: 0 });
const total = computed(() => list.data.value?.total ?? 0);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));
const rangeLabel = computed(() => t("sandboxesPage.range", { from: total.value ? (page.value - 1) * PAGE_SIZE + 1 : 0, to: (page.value - 1) * PAGE_SIZE + items.value.length, total: total.value }));
const selectedId = computed(() => (typeof route.query.sandbox === "string" ? route.query.sandbox : (items.value[0]?.id ?? null)));

const harnessOptions = computed(() => (list.data.value?.harnesses ?? []).map((value) => ({ label: value, value })));
const stateOptions = computed(() => [
  { value: "all", label: t("sandboxesPage.all"), count: counts.value.all },
  ...(["running", "no_signal", "stopped"] as const).map((value) => ({ value, label: t(`sandboxesPage.state.${value}`), count: counts.value[value] })),
]);
const sortOptions = computed(() => (["recent", "commands", "denied"] as const).map((value) => ({ value, label: t(`sandboxesPage.sort_${value}`) })));

const PAGE_SIZE = 50;
const TONE = { running: "ok", stopped: "neutral", no_signal: "warn" } as const;
const LEGEND = ["running", "stopped", "no_signal"] as const;
const noteOpen = ref(false);
/** Sin sandboxes y sin filtros: se enseña la guía en vez de la consola. */
const isEmpty = computed(() => !list.error.value && !!list.data.value && counts.value.all === 0 && !harness.value && !term.value && !deniedOnly.value);
const stateLabel = (s: SandboxDto) => t(`sandboxesPage.state.${s.state}`);

const detail = useAsync((signal) => api.getSandbox(selectedId.value!, f.resolve(), signal));
watch(selectedId, (id) => id && void detail.run(), { immediate: true });
const select = (id: string) => void router.replace({ query: { ...route.query, sandbox: id } });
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

const find = ref("");
const onlyProblems = ref(false);
const lines = computed(() => {
  const needle = find.value.trim().toLowerCase();
  return (detail.data.value?.activity ?? []).filter((a) =>
    (!onlyProblems.value || level(a) === "error" || level(a) === "deny") &&
    (!needle || `${label(a)} ${summary(a)} ${a.result ?? ""}`.toLowerCase().includes(needle)));
});
const copied = ref(false);
async function copy() {
  const text = lines.value.map((a) => [`${hms(a.time)} ${label(a)} ${summary(a)}`.trim(), a.result].filter(Boolean).join("\n")).join("\n");
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    /* sin portapapeles */
  }
}
/** Cuánto vivió: de la primera a la última señal. */
const lived = (s: SandboxDto) => {
  const seconds = Math.round((Date.parse(s.lastSignal) - Date.parse(s.firstSeen)) / 1000);
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min` : seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds} s`;
};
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

    <div v-else class="cols">
      <Card padding="none" block class="side">
        <div class="filters">
          <TextInput v-model="search" type="search" size="sm" :placeholder="t('sandboxesPage.search')" :aria-label="t('sandboxesPage.search')" data-testid="sandbox-search" />
          <SegmentedControl v-model="state" size="sm" class="states-seg" :options="stateOptions" data-testid="sandbox-state-filter" />
          <div class="line-ctl">
            <FilterPill :label="t('sandboxesPage.harness')" :model-value="harness" :options="harnessOptions" data-testid="sandbox-harness-filter" @update:model-value="harness = $event" />
            <Select v-model="sort" :options="sortOptions" :aria-label="t('sandboxesPage.sort')" data-testid="sandbox-sort" />
          </div>
          <label class="toggle"><Switch :on="deniedOnly" :aria-label="t('sandboxesPage.denied_only')" data-testid="sandbox-denied-only" @click="deniedOnly = !deniedOnly" />{{ t("sandboxesPage.denied_only") }}</label>
          <Disclosure :open="noteOpen" toggle-testid="state-note-toggle" data-testid="state-note" @toggle="noteOpen = !noteOpen">
            <template #head>{{ t("sandboxesPage.how_state_works") }}</template>
            <ul class="states">
              <li v-for="value in LEGEND" :key="value">
                <Pill :tone="TONE[value]" dot>{{ t(`sandboxesPage.state.${value}`) }}</Pill>
                <span class="muted">{{ t(`sandboxesPage.legend.${value}`) }}</span>
              </li>
            </ul>
            <p class="muted body">{{ t("sandboxesPage.how_state_body") }}</p>
          </Disclosure>
        </div>
        <div class="rows">
          <EmptyState v-if="items.length === 0" icon="search_off" :title="t('sandboxesPage.no_matches')" />
          <button v-for="s in items" :key="s.id" type="button" class="item" :class="{ selected: s.id === selectedId }" :aria-current="s.id === selectedId || undefined" data-testid="sandbox-row" @click="select(s.id)">
            <span class="mono strong id">{{ s.id }}</span>
            <span class="item-meta">
              <Pill :tone="TONE[s.state]" dot data-testid="sandbox-state">{{ stateLabel(s) }}</Pill>
              <span class="muted">{{ s.commands }} {{ t("sandboxesPage.commands").toLowerCase() }} · {{ formatRelativeTime(s.lastSignal, Date.now()) }}</span>
            </span>
          </button>
        </div>
        <Pagination class="pages" :page="page" :page-count="pageCount" @update:page="page = $event">{{ rangeLabel }}</Pagination>
      </Card>

      <div class="main" data-testid="sandbox-detail">
        <p v-if="!selectedId" class="muted">{{ t("sandboxesPage.select_one") }}</p>
        <ErrorBanner v-else-if="detail.error.value" :error="detail.error.value" @retry="detail.run()" />
        <LoadingState v-else-if="!detail.data.value" />
        <template v-else>
          <Card block class="head">
            <div class="head-row">
              <span class="mono strong head-id">{{ detail.data.value.id }}</span>
              <Pill :tone="TONE[detail.data.value.state]" dot>{{ stateLabel(detail.data.value) }}</Pill>
              <a v-if="detail.data.value.conversationId" class="link open" href="#" @click.prevent="openConversation(detail.data.value.conversationId!)">{{ t("sandboxesPage.open_conversation") }}</a>
            </div>
            <div class="facts muted">
              <span v-if="detail.data.value.taskId">{{ t("sandboxesPage.task") }} {{ detail.data.value.taskId }}</span>
              <span v-if="detail.data.value.harness">{{ t("sandboxesPage.harness") }} {{ detail.data.value.harness }}</span>
              <span>{{ t("sandboxesPage.first_seen") }}: {{ clock(detail.data.value.firstSeen) }}</span>
              <span>{{ t("sandboxesPage.lived") }} {{ lived(detail.data.value) }}</span>
              <span>{{ t("sandboxesPage.commands_denied", { commands: detail.data.value.commands, denied: detail.data.value.denied }) }}</span>
              <span v-if="detail.data.value.network">{{ t("sandboxesPage.network") }} {{ detail.data.value.network }}</span>
              <span v-if="detail.data.value.image">{{ t("sandboxesPage.image") }}: <span class="mono">{{ detail.data.value.image }}</span></span>
            </div>
          </Card>

          <div class="term">
            <div class="term-bar">
              <TextInput v-model="find" type="search" size="sm" mono class="find" :placeholder="t('sandboxesPage.find')" :aria-label="t('sandboxesPage.find')" data-testid="sandbox-find" />
              <label class="toggle"><Switch :on="onlyProblems" :aria-label="t('sandboxesPage.only_errors')" data-testid="sandbox-only-errors" @click="onlyProblems = !onlyProblems" />{{ t("sandboxesPage.only_errors") }}</label>
              <Button size="sm" class="copy" data-testid="sandbox-copy" @click="copy">{{ copied ? t("sandboxesPage.copied") : t("sandboxesPage.copy") }}</Button>
            </div>
            <div class="log" data-testid="sandbox-log">
              <p v-if="lines.length === 0" class="dur pad">{{ t("sandboxesPage.no_lines") }}</p>
              <div v-for="a in lines" :key="a.spanId" class="line" :class="level(a)" data-testid="sandbox-activity">
                <div class="row" :class="{ clickable: a.result }" :tabindex="a.result ? 0 : undefined" :role="a.result ? 'button' : undefined" @click="a.result && toggle(a.spanId)" @keydown.enter="a.result && toggle(a.spanId)">
                  <span class="ts">{{ hms(a.time) }}</span>
                  <span class="tag">{{ a.denied ? t("sandboxesPage.denied_command") : label(a) }}</span>
                  <span class="msg">{{ summary(a) }}</span>
                  <span v-if="a.exitCode !== null && a.exitCode !== 0" class="exit">exit {{ a.exitCode }}</span>
                  <span v-if="!a.event" class="dur">{{ duration(a.durationMs) }}</span>
                </div>
                <pre v-if="a.result" class="out" :class="{ open: opened.has(a.spanId) }">{{ a.result }}</pre>
              </div>
              <p v-if="detail.data.value.truncated" class="dur pad">{{ t("sandboxesPage.truncated") }}</p>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page { box-sizing: border-box; flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; gap: 12px; padding: 16px 24px 20px; background: var(--mt-bg); }
.states { display: flex; flex-direction: column; gap: 8px; margin: 0 0 8px; padding: 0; list-style: none; font-size: 12px; }
.states li { display: flex; align-items: center; gap: 8px; }
.filters :deep(.mt-fold) { border: 0; }
.filters :deep(.martia-fold__head) { padding: 4px 0; font-size: 12px; color: var(--mt-accent-text); }
.guide { width: 100%; max-width: 640px; margin: 24px auto 0; display: flex; flex-direction: column; gap: 14px; }
.guide-icon { color: var(--mt-accent-text); }
.guide-title { margin: 0; font-size: 18px; font-weight: 600; }
.guide-code { padding: 10px 14px; }
.body { margin: 0 0 4px; max-width: 760px; font-size: 13px; line-height: 1.5; }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: 340px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 16px; }
.side { min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.filters { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-bottom: 1px solid var(--mt-line); }
.states-seg { flex-wrap: wrap; }
.line-ctl { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.toggle { display: flex; align-items: center; gap: 8px; font-size: 12px; cursor: pointer; }
.rows { flex: 1; min-height: 0; overflow-y: auto; }
.item { display: flex; flex-direction: column; gap: 4px; width: 100%; padding: 9px 12px; border: 0; border-bottom: 1px solid var(--mt-line); background: none; color: var(--mt-ink); font: inherit; text-align: left; cursor: pointer; }
.item:hover { background: var(--wf-hover); }
.item.selected { background: var(--mt-accent-tint); }
.id { font-size: 12px; overflow-wrap: anywhere; }
.item-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.pages { padding: 8px 12px; border-top: 1px solid var(--mt-line); flex-wrap: wrap; gap: 6px; }
.main { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 12px; }
.head { display: flex; flex-direction: column; gap: 6px; }
.head-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.head-id { font-size: 15px; overflow-wrap: anywhere; }
.open { margin-left: auto; }
.facts { display: flex; flex-wrap: wrap; gap: 4px 20px; font-size: 12.5px; }
/* la consola es oscura en los dos temas */
.term { --term-bg: #10211f; --term-line: #27403d; --term-text: #e8f2f0; --term-dim: #8da19e; --term-accent: #7ccdc4; --term-err: #ff9a8a; flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: var(--mt-radius-lg); background: var(--term-bg); color: var(--term-text); overflow: hidden; }
.term-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 10px 14px; border-bottom: 1px solid var(--term-line); }
.find { max-width: 280px; }
.copy { margin-left: auto; }
.log { flex: 1; min-height: 0; overflow: auto; font-family: var(--mt-mono); font-size: 12.5px; line-height: 1.6; padding: 8px 0; }
.line { border-left: 3px solid transparent; }
.line.event { border-left-color: var(--term-accent); }
.line.error, .line.deny { border-left-color: var(--term-err); background: rgba(255, 154, 138, 0.1); }
.row { display: flex; gap: 10px; padding: 4px 12px; align-items: baseline; }
.row.clickable { cursor: pointer; }
.row.clickable:hover { background: var(--term-line); }
.ts, .dur { color: var(--term-dim); flex: none; }
.tag { flex: none; min-width: 84px; font-weight: 700; color: var(--term-accent); }
.line.error .tag, .line.deny .tag { color: var(--term-err); }
.msg { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.exit { color: var(--term-err); font-weight: 700; flex: none; }
.out { margin: 0 12px 4px 112px; max-height: 4.8em; overflow: hidden; color: var(--term-dim); white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.out.open { max-height: none; }
.pad { padding: 8px 14px; margin: 0; }
.link { color: var(--mt-accent-text); }
@media (max-width: 1100px) { .cols { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; } .rows { max-height: 320px; } .log { min-height: 320px; } }
</style>
