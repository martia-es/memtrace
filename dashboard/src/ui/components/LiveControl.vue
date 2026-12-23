<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { formatRelativeTime } from "../i18n/format";
import type { LiveConnection, LiveMode } from "@/domain/refresh";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import { t } from "../i18n";

defineProps<{ mode: LiveMode; connection: LiveConnection; updatedAt: number | null; loading?: boolean }>();
defineEmits<{ "update:mode": [LiveMode]; refresh: [] }>();

// Own clock so "updated N s ago" advances between refreshes
const now = ref(Date.now());
const ticker = setInterval(() => (now.value = Date.now()), 1000);
onBeforeUnmount(() => clearInterval(ticker));
</script>

<template>
  <button type="button" class="live" aria-haspopup="menu" :aria-label="t('live.autoRefresh')">
    <span class="dot" :class="{ on: mode === 'live' && connection !== 'slow', slow: mode === 'live' && connection === 'slow' }" aria-hidden="true" />
    {{ mode === "paused" ? t("live.paused") : connection === "slow" ? t("live.slow") : t("live.live") }}
    <Menu auto-close anchor="bottom right" self="top right" :offset="[0, 6]">
      <div class="menu" role="group" :aria-label="t('live.autoRefresh')">
        <span class="status" aria-live="off">{{ updatedAt ? t("live.updated", { when: formatRelativeTime(new Date(updatedAt).toISOString(), now) }) : t("live.loading") }}</span>
        <MenuItem :active="mode === 'live'" @click="$emit('update:mode', 'live')">{{ t("live.liveOption") }}</MenuItem>
        <MenuItem :active="mode === 'paused'" @click="$emit('update:mode', 'paused')">{{ t("live.pausedOption") }}</MenuItem>
        <MenuItem class="refresh" :disabled="loading" @click="$emit('refresh')">{{ t("live.refreshNow") }}</MenuItem>
      </div>
    </Menu>
  </button>
</template>

<style scoped>
.live {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  box-sizing: border-box;
  padding: 0 11px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
  background: var(--mt-card);
  color: var(--mt-ink);
  font: inherit;
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  cursor: pointer;
}
.live:hover {
  background: var(--mt-soft);
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--mt-faint);
}
.dot.slow {
  background: var(--q-warning);
}
.dot.on {
  background: var(--q-positive);
  animation: pulse 2s ease-in-out infinite;
}
.menu {
  display: flex;
  flex-direction: column;
  min-width: 230px;
  padding: 6px;
}
.status {
  padding: 4px 10px 6px;
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  white-space: nowrap;
}
.refresh {
  margin-top: 4px;
  border-top: 1px solid var(--mt-line);
  border-radius: 0;
}
@keyframes pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(33, 186, 69, 0.55); }
  50% { box-shadow: 0 0 0 5px rgba(33, 186, 69, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .dot.on { animation: none; }
}
</style>
