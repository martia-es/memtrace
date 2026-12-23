<script setup lang="ts">
/**
 * Lista de versiones de un prompt: buscador, las fijadas por tag arriba y el resto agrupado por mes. La usan el desplegable del texto
 * y la pestaña Versions, así que la selección vive en la página y aquí solo se emite `pick`.
 */
import { computed, ref } from "vue";
import type { PromptVersionDto } from "@contract";
import { formatDateTime } from "@/domain/format";
import { formatRelativeTime } from "../i18n/format";
import { filterVersions, groupByMonth, shortHash } from "@/domain/prompt-release";
import EnvFlag from "./EnvFlag.vue";
import Pill from "./Pill.vue";
import TextInput from "./TextInput.vue";
import { t, tp } from "../i18n";

const props = defineProps<{
  versions: PromptVersionDto[];
  selected: number | null;
  /** tags por versión, ya ordenados por entorno */
  tagsByVersion: Map<number, string[]>;
  pinned: { tag: string; version: number; message: string; contentHash: string }[];
  /** entornos donde corre una versión */
  running: (version: number) => string[];
  authorName: (userId: string | null) => string | null;
  /** cuántas versiones va por detrás el entorno protegido que sirve esta versión (0 si ninguno o está al día) */
  behindBy?: (version: number) => number;
}>();
defineEmits<{ pick: [version: number] }>();

const nowMs = Date.now();
const query = ref("");
const visible = computed(() => filterVersions(props.versions, query.value));
const groups = computed(() => groupByMonth(visible.value));
</script>

<template>
  <div class="version-list-root">
    <div class="rail-head">
      <div class="rail-title"><strong>{{ t("promptVersionList.versions") }}</strong><span class="mono soft">{{ tp("promptVersionList.total", versions.length) }}</span></div>
      <TextInput v-model="query" type="search" :placeholder="t('promptVersionList.v_number_or_message')" data-testid="version-search" />
    </div>

    <div v-if="pinned.length > 0 && !query" class="pinned" data-testid="pinned">
      <span class="eyebrow">{{ t("promptVersionList.pinned_by_tags") }}</span>
      <button
        v-for="p in pinned"
        :key="p.tag"
        type="button"
        class="version compact"
        :class="{ active: p.version === selected }"
        :data-testid="`pinned-${p.tag}`"
        @click="$emit('pick', p.version)"
      >
        <EnvFlag :env="p.tag" />
        <strong class="mono" :title="`v${p.version}`">{{ shortHash(p) }}</strong>
        <span v-if="p.message" class="version-msg">{{ p.message }}</span>
      </button>
    </div>

    <div class="all" data-testid="version-list">
      <p v-if="visible.length === 0" class="soft empty-list" data-testid="no-versions">{{ t("promptVersionList.no_version_matches_query", { query }) }}</p>
      <template v-for="group in groups" :key="group.key">
        <span class="eyebrow group-label">{{ group.label.toUpperCase() }}</span>
        <button
          v-for="v in group.items"
          :key="v.version"
          type="button"
          class="version"
          :class="{ active: v.version === selected }"
          :data-testid="`version-${v.version}`"
          @click="$emit('pick', v.version)"
        >
          <span class="version-head">
            <strong class="mono" :title="`v${v.version}`">{{ shortHash(v) }}</strong>
            <Pill v-if="v.status === 'draft'" :data-testid="`draft-${v.version}`" class="draft-pill">{{ t("promptVersionList.draft") }}</Pill>
            <EnvFlag v-for="tag in tagsByVersion.get(v.version) ?? []" :key="tag" :env="tag" />
            <span class="grow" />
            <span v-if="(behindBy?.(v.version) ?? 0) > 0" class="behind" :data-testid="`behind-${v.version}`">{{ t("promptVersionList.behind_by", { count: behindBy!(v.version) }) }}</span>
            <span class="mono version-date" :title="formatDateTime(v.createdAt)">{{ formatRelativeTime(v.createdAt, nowMs) }}</span>
          </span>
          <span v-if="v.message" class="version-msg">{{ v.message }}</span>
          <span v-if="authorName(v.createdBy)" class="version-author" :data-testid="`author-${v.version}`">{{ t("promptVersionList.by_name", { name: authorName(v.createdBy) }) }}</span>
          <span v-if="running(v.version).length > 0" class="running" :data-testid="`running-${v.version}`">{{ t("promptVersionList.running_in_envs", { envs: running(v.version).join(", ") }) }}</span>
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.version-list-root {
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.soft {
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  margin: 0;
}
.grow {
  flex: 1;
}
.eyebrow {
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
  letter-spacing: 0.08em;
  color: var(--mt-faint);
}
.rail-head {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 12px 8px;
}
.rail-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: var(--mt-fs-md);
}
.pinned {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 12px 8px;
  border-bottom: 1px solid var(--mt-line);
}
.all {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 12px 12px;
}
.group-label {
  display: block;
  padding: 8px 0 4px;
}
.empty-list {
  padding: 12px 0;
}
.version {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1.5px solid transparent;
  border-radius: var(--mt-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* línea de tiempo: un punto por versión unido por un hilo (no en las fijadas, que van en fila) */
.version:not(.compact) {
  position: relative;
  padding-left: 28px;
}
.version:not(.compact)::before {
  content: "";
  position: absolute;
  left: 8px;
  top: 14px;
  width: 8px;
  height: 8px;
  box-sizing: border-box;
  border-radius: 2px;
  border: 2px solid var(--mt-muted);
  background: var(--mt-card);
}
.version:not(.compact)::after {
  content: "";
  position: absolute;
  left: 11px;
  top: 26px;
  bottom: -8px;
  width: 2px;
  background: var(--mt-line);
}
.version:not(.compact):last-child::after {
  display: none;
}
.version.active:not(.compact)::before {
  border-color: var(--mt-accent);
  background: var(--mt-accent);
}
.version.compact {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
}
.version:hover {
  background: var(--mt-soft-2);
}
.version:focus-visible {
  outline: 2px solid var(--mt-accent);
  outline-offset: 1px;
}
.version.active,
.version.active:hover {
  background: var(--mt-accent-tint);
  box-shadow: inset 0 0 0 1.5px var(--mt-brand);
  color: var(--mt-ink);
}
.version-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.version-msg {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--mt-fs-md);
}
.version-author {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--mt-fs-sm);
  color: var(--mt-text-soft, inherit);
  opacity: 0.75;
}
.version-date {
  font-size: var(--mt-fs-sm);
  color: var(--mt-faint);
}
.version.active .version-date {
  color: var(--mt-muted);
}
.running {
  font-size: var(--mt-fs-sm);
  font-weight: 600;
  color: var(--mt-ok-ink);
}
.behind {
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  color: var(--mt-warn-ink);
}
.draft-pill {
  background: var(--mt-warn-bg);
  color: var(--mt-warn-ink);
}
</style>
