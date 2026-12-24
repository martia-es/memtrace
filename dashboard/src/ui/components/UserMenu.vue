<script setup lang="ts">
import { computed, ref } from "vue";
import { fetchCsrfToken, postSignOut } from "@/adapters/outbound/browser-auth";
import { useAsync } from "../composables/useAsync";
import { useTour } from "../composables/useTour";
import { useIdentityApi } from "../composables/useIdentityApi";
import { useTheme } from "../composables/useTheme";
import { setUserMode } from "../composables/useAssistantDisplay";
import PreferencesModal from "./PreferencesModal.vue";
import { useI18n } from "../i18n";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import ProfilePhotoModal from "./ProfilePhotoModal.vue";
import PersonAvatar from "./assistants/PersonAvatar.vue";
// signOut import removed (next-auth/react is React‑only and not usable in Vue)

const DOCS_URL = "https://docs.memtrace.com";

defineProps<{ collapsed: boolean }>();

const identityApi = useIdentityApi();
const { requestTour } = useTour();
const me = useAsync((signal) => identityApi.getMe(signal));

const { theme, toggle: toggleTheme } = useTheme();
const { t, locale, locales, setLocale } = useI18n();
const langOpen = ref(false);
const current = computed(() => locales.find((l) => l.id === locale.value) ?? locales[0]!);

const handleSignOut = async () => {
  try {
    const csrfToken = await fetchCsrfToken();
    await postSignOut(csrfToken, "/login");
  } catch (e) {
    console.warn("Logout request failed:", e);
  } finally {
    // Force a full page reload to clear any client‑side state
    window.location.href = "/login";
  }
};

// sin foto, se recuerda cada vez que se abre la herramienta (MainLayout monta este menú una vez por carga)
const photoOpen = ref(false);
const reminding = ref(false);
const preferencesOpen = ref(false);
void me.run().then((user) => {
  if (user) setUserMode(user.assistantMode ?? null);
  if (user && !user.image) reminding.value = photoOpen.value = true;
});

function openPhoto() {
  reminding.value = false;
  photoOpen.value = true;
}
</script>

<template>
  <div v-if="me.data.value" class="user-menu" :class="{ collapsed }">
    <button type="button" class="user-trigger" :title="collapsed ? (me.data.value.name ?? me.data.value.email) : undefined">
      <PersonAvatar class="avatar" :name="me.data.value.name" :email="me.data.value.email" :image="me.data.value.image" :size="32" />
      <span v-if="!collapsed" class="user-info">
        <span class="user-name">{{ me.data.value.name ?? me.data.value.email }}</span>
        <span class="user-email">{{ me.data.value.email }}</span>
      </span>
      <Menu auto-close anchor="top left" self="bottom left" :offset="[0, 8]" class="user-menu-popover">
        <div class="menu-header">
          <PersonAvatar class="avatar" :name="me.data.value.name" :email="me.data.value.email" :image="me.data.value.image" :size="36" />
          <span class="menu-header-info">
            <span class="user-name">{{ me.data.value.name ?? me.data.value.email }}</span>
            <span class="user-email">{{ me.data.value.email }}</span>
          </span>
        </div>
        <div class="menu-divider" />
        <MenuItem data-testid="my-photo" @click="openPhoto">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
          </svg>
          {{ t("profilePhoto.title") }}
        </MenuItem>
        <MenuItem data-testid="my-preferences" @click="preferencesOpen = true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
          </svg>
          {{ t("preferences.title") }}
        </MenuItem>
        <MenuItem @click="toggleTheme">
          <svg v-if="theme === 'dark'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
          <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
          </svg>
          {{ t("common.theme", { mode: theme === "dark" ? t("common.dark") : t("common.light") }) }}
        </MenuItem>
        <MenuItem data-testid="replay-tour" @click="requestTour">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" />
          </svg>
          {{ t("tour.replay") }}
        </MenuItem>
        <MenuItem :href="DOCS_URL">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
          {{ t("common.documentation") }}</MenuItem>
        <MenuItem class="lang-toggle" :aria-expanded="langOpen" data-testid="language-toggle" @click.stop="langOpen = !langOpen">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
          <span class="lang-name">{{ t("common.language") }}</span>
          <span class="lang-current">{{ current.flag }} {{ current.label }}</span>
          <span class="lang-chevron" :class="{ open: langOpen }" aria-hidden="true">›</span>
        </MenuItem>
        <div v-if="langOpen" class="lang-list" role="group" :aria-label="t('common.language')">
          <MenuItem v-for="l in locales" :key="l.id" :active="locale === l.id" :data-testid="`locale-${l.id}`" @click="setLocale(l.id)">
            <span class="lang-flag" aria-hidden="true">{{ l.flag }}</span>{{ l.label }}
          </MenuItem>
        </div>
        <div class="menu-divider" />
        <MenuItem danger @click="handleSignOut">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" />
          </svg>
          {{ t("common.signOut") }}
        </MenuItem>
      </Menu>
    </button>
    <PreferencesModal v-if="preferencesOpen" @close="preferencesOpen = false" />
    <ProfilePhotoModal v-if="photoOpen" :user="me.data.value" :reminder="reminding" @changed="me.run()" @close="photoOpen = false" />
  </div>
</template>

<style scoped>
.user-menu {
  margin-top: auto;
}
.user-trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border: none;
  background: transparent;
  border-radius: var(--mt-radius-lg);
  cursor: pointer;
  text-align: left;
  font: inherit;
  color: inherit;
  transition: background 0.2s ease;
}
.user-trigger:hover {
  background: var(--mt-soft);
}
.collapsed .user-trigger {
  justify-content: center;
  padding: 8px 0;
}
.user-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.user-name {
  font-size: var(--mt-fs-md);
  font-weight: 600;
  color: var(--mt-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-email {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lang-toggle .lang-name { flex: 1; }
.lang-toggle .lang-current { color: var(--mt-muted); font-size: var(--mt-fs-sm); }
.lang-toggle .lang-chevron { color: var(--mt-muted); transition: transform 0.15s ease; }
.lang-toggle .lang-chevron.open { transform: rotate(90deg); }
.lang-list { padding-left: 14px; }
.lang-flag { font-size: var(--mt-fs-lg); line-height: 1; }
</style>

<style>
.user-menu-popover {
  border-radius: var(--mt-radius-lg);
  box-shadow: var(--mt-shadow), 0 0 0 1px var(--mt-line);
  overflow: hidden;
}
.user-menu-popover .menu-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  min-width: 220px;
}
.user-menu-popover .menu-header-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.user-menu-popover .user-name {
  font-size: var(--mt-fs-md);
  font-weight: 600;
  color: var(--mt-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-menu-popover .user-email {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-menu-popover .menu-divider {
  height: 1px;
  background: var(--mt-line);
  margin: 0 0 6px;
}

</style>
