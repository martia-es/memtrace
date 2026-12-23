<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import { useQuasar } from "quasar";
import type { ModelQualityCandidatesResponse } from "@contract";
import { useAsync } from "../composables/useAsync";
import { useIdentityApi } from "../composables/useIdentityApi";
import Button from "./Button.vue";
import EmptyState from "./EmptyState.vue";
import ErrorBanner from "./ErrorBanner.vue";
import LoadingState from "./LoadingState.vue";
import Pill from "./Pill.vue";
import Radio from "./Radio.vue";
import SegmentedControl from "./SegmentedControl.vue";
import { t, dateLocale } from "../i18n";

/**
 * «Confirm Arena matches» (ADR-025): para cada modelo del catálogo que Arena publica con otro nombre, la persona elige qué entrada es el
 * mismo modelo. Solo decide de dónde sale la puntuación de calidad; no cambia nada de cómo corre el agente. Las decisiones valen para toda
 * la organización y quedan en la auditoría. La API exige `pricing:manage`.
 */
const props = defineProps<{ experimentId: string; focusKey?: string | null }>();
const emit = defineEmits<{ close: []; changed: [] }>();

const api = useIdentityApi();
const $q = useQuasar();
const list = useAsync<ModelQualityCandidatesResponse>((signal) => api.listModelQualityCandidates(props.experimentId, "all", signal));

type Group = ModelQualityCandidatesResponse["items"][number];
const tab = ref<"in_use" | "others">("in_use");
/** la entrada elegida de cada modelo; por defecto la del nombre más cercano */
const picked = reactive<Record<string, string>>({});
const busy = reactive<Record<string, boolean>>({});
const failed = reactive<Record<string, string>>({});
const done = reactive<Record<string, true>>({});

const groups = computed(() => (list.data.value?.items ?? []).filter((g) => !done[g.modelKey]));
const inUse = computed(() => groups.value.filter((g) => g.inUse));
const others = computed(() => groups.value.filter((g) => !g.inUse));
const PAGE = 20;
const limit = ref(PAGE);
const all = computed(() => (tab.value === "in_use" ? inUse.value : others.value));
const shown = computed(() => all.value.slice(0, limit.value));
const hidden = computed(() => Math.max(0, all.value.length - limit.value));
const tabs = computed(() => [
  { value: "in_use", label: t("modelMatchDrawer.in_use"), count: inUse.value.length },
  { value: "others", label: t("modelMatchDrawer.others"), count: others.value.length },
]);

function choice(g: Group): string | undefined {
  return picked[g.modelKey] ?? g.candidates[0]?.arenaName;
}

async function load() {
  const result = await list.run();
  if (!result) return;
  const focus = props.focusKey ? result.items.find((g) => g.modelKey === props.focusKey) : undefined;
  // sin nadie en uso, la pestaña vacía no ayuda: se abre la otra
  tab.value = focus ? (focus.inUse ? "in_use" : "others") : result.items.some((g) => g.inUse) || result.items.length === 0 ? "in_use" : "others";
  if (focus) {
    await nextTick();
    [...document.querySelectorAll("[data-testid^='match-card-']")].find((el) => el.getAttribute("data-testid") === `match-card-${focus.modelKey}`)?.scrollIntoView?.({ block: "start" });
  }
}
onMounted(load);

async function settle(g: Group, body: Parameters<typeof api.decideModelMatch>[2], message: string) {
  busy[g.modelKey] = true;
  delete failed[g.modelKey];
  try {
    await api.decideModelMatch(props.experimentId, g.modelKey, body);
    done[g.modelKey] = true;
    $q.notify({ message, color: "positive", timeout: 3000 });
    emit("changed");
  } catch (error) {
    failed[g.modelKey] = error instanceof Error ? error.message : String(error);
  } finally {
    busy[g.modelKey] = false;
  }
}

const confirm = (g: Group) => {
  const arenaName = choice(g);
  if (arenaName) void settle(g, { decision: "confirm", arenaName }, t("modelMatchDrawer.model_now_shows_the_score_of", { model: g.modelKey, arena: arenaName }));
};
const none = (g: Group) => void settle(g, { decision: "reject", arenaNames: g.candidates.map((c) => c.arenaName) }, t("modelMatchDrawer.model_those_entries_will_not_be", { model: g.modelKey }));
const noEquivalent = (g: Group) => void settle(g, { decision: "no_equivalent" }, t("modelMatchDrawer.model_marked_as_not_listed_by", { model: g.modelKey }));

</script>

<template>
  <Teleport to="body">
    <Transition name="drawer-fade" appear>
      <div class="drawer-backdrop" data-testid="match-backdrop" @click="emit('close')" />
    </Transition>
    <Transition name="drawer-slide" appear>
      <aside class="drawer" role="dialog" :aria-label="t('modelMatchDrawer.confirm_arena_matches')" data-testid="match-drawer" @keydown.esc="emit('close')">
        <header class="head">
          <div class="head-row">
            <h2>{{ t("modelMatchDrawer.confirm_arena_matches") }}</h2>
            <Button variant="icon" :aria-label="t('modelMatchDrawer.close')" data-testid="match-close" @click="emit('close')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </Button>
          </div>
          <p class="intro">
            {{ t("modelMatchDrawer.arena_lists_models_under_its_own") }}
          </p>
          <div class="tabs">
            <SegmentedControl :options="tabs" :model-value="tab" size="sm" :aria-label="t('modelMatchDrawer.models_to_review')" @update:model-value="tab = $event as 'in_use' | 'others'; limit = PAGE" />
            <span class="hint">{{ t("modelMatchDrawer.in_use_seen_in_your_traces") }}</span>
          </div>
        </header>

        <div class="body">
          <ErrorBanner v-if="list.error.value" :error="list.error.value" @retry="load" />
          <LoadingState v-else-if="list.loading.value && !list.data.value" />
          <EmptyState v-else-if="groups.length === 0" icon="check_circle" :title="t('modelMatchDrawer.nothing_to_confirm')">{{ t("modelMatchDrawer.every_model_with_a_candidate_has") }}</EmptyState>
          <EmptyState v-else-if="shown.length === 0" icon="check_circle" :title="tab === 'in_use' ? t('modelMatchDrawer.no_model_in_use_is_waiting') : t('modelMatchDrawer.no_other_model_is_waiting')">
            {{ tab === "in_use" ? t("modelMatchDrawer.the_ones_you_use_already_have") : t("modelMatchDrawer.nothing_else_has_a_candidate") }}
          </EmptyState>

          <section v-for="g in shown" :key="g.modelKey" class="card" :data-testid="`match-card-${g.modelKey}`">
            <header class="card-head">
              <span class="label">{{ t("modelMatchDrawer.your_model") }}</span>
              <code class="model">{{ g.model }}</code>
              <Pill v-if="g.inUse" tone="info">{{ t("modelMatchDrawer.in_use") }}</Pill>
            </header>
            <p class="ask">{{ t("modelMatchDrawer.arena_lists_it_as_choose_one") }}</p>
            <ul class="options">
              <li v-for="(c, i) in g.candidates" :key="c.arenaName">
                <Radio
                  class="option"
                  :class="{ chosen: choice(g) === c.arenaName }"
                  :name="`match-${g.modelKey}`"
                  :model-value="choice(g)"
                  :value="c.arenaName"
                  :data-testid="`match-option-${g.modelKey}-${i}`"
                  @update:model-value="picked[g.modelKey] = String($event)"
                >
                  <span class="opt">
                    <span class="opt-main">
                      <code class="arena-name">{{ c.arenaName }}</code>
                      <Pill v-if="i === 0" tone="info">{{ t("modelMatchDrawer.closest_name") }}</Pill>
                    </span>
                    <span class="reason">{{ c.reason }}</span>
                  </span>
                  <span class="opt-score">
                    <b>{{ c.elo }}</b> <small>±{{ c.ci }}</small>
                    <small class="votes">#{{ c.rank }} · {{ t("modelMatchDrawer.count_votes", { count: c.votes.toLocaleString(dateLocale("en-US")) }) }}</small>
                  </span>
                </Radio>
              </li>
            </ul>
            <p v-if="failed[g.modelKey]" class="error" role="alert" :data-testid="`match-error-${g.modelKey}`">{{ t('modelMatchDrawer.could_not_save_error', { error: failed[g.modelKey] }) }}</p>
            <footer class="actions">
              <Button variant="primary" :loading="busy[g.modelKey]" :disabled="!choice(g)" :data-testid="`match-confirm-${g.modelKey}`" @click="confirm(g)">{{ t("modelMatchDrawer.confirm_match") }}</Button>
              <Button variant="link" :disabled="busy[g.modelKey]" :data-testid="`match-none-${g.modelKey}`" @click="none(g)">{{ t("modelMatchDrawer.none_of_these") }}</Button>
              <Button variant="link" :disabled="busy[g.modelKey]" :data-testid="`match-noequiv-${g.modelKey}`" @click="noEquivalent(g)">{{ t("modelMatchDrawer.arena_doesn_t_list_it") }}</Button>
              <span class="grow" />
              <span class="saved">{{ t("modelMatchDrawer.saved_later_syncs_keep_it") }}</span>
            </footer>
          </section>
          <Button v-if="hidden > 0" class="more" data-testid="match-more" @click="limit += PAGE">{{ t("modelMatchDrawer.show_count_more_left_left", { count: Math.min(PAGE, hidden), left: hidden }) }}</Button>
        </div>

        <footer class="foot">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          <span>{{ t("modelMatchDrawer.decisions_apply_to_the_whole_organizatio") }}</span>
        </footer>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
.drawer-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(10, 35, 33, 0.28); }
.drawer {
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 1001; width: min(600px, 100vw);
  display: flex; flex-direction: column; background: var(--mt-surface, var(--mt-bg)); border-left: 1px solid var(--mt-line); box-shadow: -16px 0 40px rgba(10, 35, 33, 0.18);
}
.drawer-fade-enter-active, .drawer-fade-leave-active { transition: opacity 0.2s ease; }
.drawer-fade-enter-from, .drawer-fade-leave-to { opacity: 0; }
.drawer-slide-enter-active { transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1); }
.drawer-slide-enter-from { transform: translateX(100%); }
@media (prefers-reduced-motion: reduce) { .drawer-fade-enter-active, .drawer-fade-leave-active, .drawer-slide-enter-active { transition: none; } }

.head { flex: none; padding: 18px 24px 14px; border-bottom: 1px solid var(--mt-line); display: flex; flex-direction: column; gap: 8px; }
.head-row { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: var(--mt-fs-lg); font-weight: 800; letter-spacing: -0.01em; }
.intro { margin: 0; color: var(--mt-muted); line-height: 1.45; font-size: var(--mt-fs-md); }
.tabs { display: flex; align-items: center; gap: 12px; padding-top: 4px; }
.hint { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 24px; display: flex; flex-direction: column; gap: 14px; }

.card { flex: none; border: 1px solid var(--mt-line); border-radius: var(--mt-radius-lg); background: var(--mt-bg); overflow: hidden; }
.card-head { display: flex; align-items: center; gap: 10px; padding: 12px 16px; background: var(--mt-soft); border-bottom: 1px solid var(--mt-line); }
.label { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.model { font-size: var(--mt-fs-md); }
.ask { margin: 0; padding: 12px 16px 6px; font-size: var(--mt-fs-sm); font-weight: 800; letter-spacing: 0.06em; color: var(--mt-muted); }
.options { list-style: none; margin: 0; padding: 0 8px; display: flex; flex-direction: column; gap: 4px; }
.option { width: 100%; box-sizing: border-box; align-items: flex-start; gap: 12px; padding: 10px 8px; border: 1px solid transparent; border-radius: var(--mt-radius-lg); }
.option.chosen { background: var(--mt-accent-soft); border-color: var(--mt-accent); }
.option :deep(.dot) { margin-top: 3px; }
.opt { display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0; }
.opt-main { display: flex; align-items: center; gap: 8px; min-width: 0; }
.arena-name { font-size: var(--mt-fs-md); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.reason { font-size: var(--mt-fs-sm); font-weight: 500; color: var(--mt-muted); }
.opt-score { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex: none; font-variant-numeric: tabular-nums; }
.opt-score small { font-size: var(--mt-fs-sm); font-weight: 500; color: var(--mt-muted); }
.error { margin: 6px 16px 0; color: var(--mt-err-ink); font-size: var(--mt-fs-md); }
.actions { display: flex; align-items: center; gap: 12px; padding: 10px 16px 14px; flex-wrap: wrap; }
.grow { flex: 1; }
.more { align-self: center; flex: none; }
.saved { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.foot { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 24px; border-top: 1px solid var(--mt-line); background: var(--mt-soft); color: var(--mt-muted); font-size: var(--mt-fs-sm); line-height: 1.4; }
.foot svg { flex: none; }
</style>
