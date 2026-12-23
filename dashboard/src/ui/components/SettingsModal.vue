<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useQuasar } from "quasar";
import "@/styles/admin.css";
import { useIdentityApi } from "../composables/useIdentityApi";
import { initials, notifyErrorWith, useAdminDirectory } from "../composables/useAdminDirectory";
import { useRoute, useRouter } from "vue-router";
import { settingsLocation, useSettingsModal } from "../composables/useSettingsModal";
import { experimentSections, organizationSections, resolveSection, withGroupHeaders, type SettingsSection } from "../composables/useSettingsSections";
import Modal from "./Modal.vue";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import Button from "./Button.vue";
import TextInput from "./TextInput.vue";
import LoadingState from "./LoadingState.vue";
import OrganizationSettings from "./admin/OrganizationSettings.vue";
import ExperimentSettings from "./admin/ExperimentSettings.vue";
import AllMembers from "./admin/AllMembers.vue";
import AccessTokens from "./admin/AccessTokens.vue";
import PartnerClients from "./admin/PartnerClients.vue";
import { t } from "../i18n";

/**
 * Settings (ADR-037): un modal sobre la app con el menú agrupado a la izquierda y la sección a la derecha. El selector de
 * arriba elige el ámbito (una organización o uno de sus experimentos); «Clients» y «All members» son ámbitos de una sola
 * sección. Qué está abierto vive en la URL (`useSettingsModal`).
 */
const api = useIdentityApi();
const $q = useQuasar();
const dir = useAdminDirectory();
const route = useRoute();
const router = useRouter();
const { target, select, close } = useSettingsModal();

const loaded = ref(false);
onMounted(async () => {
  await dir.load();
  loaded.value = true;
  // sin ninguna organización no hay nada que configurar: se ofrece crear la primera
  if (!dir.loadError.value && !dir.organizations.value.length) showCreate.value = true;
});

// ---- ámbito actual ----
const organization = computed(() => {
  const tg = target.value;
  if (tg?.scope === "org") return dir.organizations.value.find((o) => o.id === tg.id) ?? null;
  if (tg?.scope === "exp") {
    const experiment = dir.experiments.value.find((e) => e.id === tg.id);
    return dir.organizations.value.find((o) => o.id === experiment?.organizationId) ?? null;
  }
  return null;
});
const experiment = computed(() => {
  const tg = target.value;
  return tg?.scope === "exp" ? (dir.experiments.value.find((e) => e.id === tg.id) ?? null) : null;
});

const keyCount = ref<number | null>(null);
watch(
  () => (target.value?.scope === "exp" ? target.value.id : null),
  async (experimentId) => {
    keyCount.value = null;
    if (!experimentId) return;
    try {
      keyCount.value = (await api.listApiKeys(experimentId)).length;
    } catch {
      keyCount.value = null;
    }
  },
  { immediate: true },
);

const sections = computed<SettingsSection[]>(() => {
  const tg = target.value;
  if (tg?.scope === "org" && organization.value) {
    return organizationSections(organization.value, dir.experiments.value.filter((e) => e.organizationId === tg.id), dir.membersByOrg[tg.id]);
  }
  if (tg?.scope === "exp" && experiment.value) return experimentSections(experiment.value, keyCount.value, dir.membersByExperiment[tg.id]);
  return [];
});
const activeSection = computed(() => {
  const tg = target.value;
  return resolveSection(sections.value, tg && (tg.scope === "org" || tg.scope === "exp") ? tg.section : undefined);
});
const activeLabel = computed(() => {
  const tg = target.value;
  if (tg?.scope === "clients") return t("adminHomePage.clients");
  if (tg?.scope === "members") return t("adminHomePage.all_members");
  if (tg?.scope === "tokens") return t("accessTokens.title");
  return sections.value.find((s) => s.id === activeSection.value)?.label ?? t("common.settings");
});

// ---- menú izquierdo: buscador sobre las secciones del ámbito ----
const query = ref("");
watch(target, (now, before) => {
  if (now?.scope !== before?.scope || (now && before && "id" in now && "id" in before && now.id !== before.id)) query.value = "";
});
const visibleSections = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = q ? sections.value.filter((s) => s.label.toLowerCase().includes(q) || s.group.toLowerCase().includes(q)) : sections.value;
  return withGroupHeaders(list);
});

function sectionLocation(section: string) {
  const tg = target.value;
  return settingsLocation(route.query, tg?.scope === "org" || tg?.scope === "exp" ? { scope: tg.scope, id: tg.id, section } : { scope: "members" });
}
function goSection(section: string) {
  void router.replace(sectionLocation(section));
}

// ---- selector de ámbito ----
const scopeName = computed(() => {
  const tg = target.value;
  if (tg?.scope === "clients") return t("adminHomePage.clients");
  if (tg?.scope === "members") return t("adminHomePage.all_members");
  if (tg?.scope === "tokens") return t("accessTokens.title");
  if (experiment.value) return experiment.value.name;
  return organization.value?.name ?? t("common.settings");
});
const scopeLabel = computed(() => {
  const tg = target.value;
  if (tg?.scope === "exp") return `${t("experiment.experiment")} · ${organization.value?.name ?? ""}`.toUpperCase();
  if (tg?.scope === "org") return t("settingsModal.organization").toUpperCase();
  return t("common.settings").toUpperCase();
});
const orgGroups = computed(() =>
  dir.organizations.value.map((o) => ({ organization: o, experiments: dir.experiments.value.filter((e) => e.organizationId === o.id) })),
);
const menu = ref<{ hide: () => void } | null>(null);
function pick(next: Parameters<typeof select>[0]) {
  menu.value?.hide();
  void select(next);
}

// ---- nueva organización ----
const showCreate = ref(false);
const newName = ref("");
const creating = ref(false);
async function createOrganization() {
  if (!newName.value.trim()) return;
  creating.value = true;
  try {
    const created = await api.createOrganization(newName.value.trim());
    newName.value = "";
    showCreate.value = false;
    await dir.reload();
    void select({ scope: "org", id: created.id });
  } catch (error) {
    notifyErrorWith($q.notify, t("adminHomePage.could_not_create_organization"), error);
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <Modal :title="t('common.settings')" wide fixed @close="close">
    <div class="st-layout" data-testid="settings-modal">
      <nav class="st-nav" :aria-label="t('common.settings')" data-testid="settings-nav">
        <button type="button" class="st-scope" aria-haspopup="menu" data-testid="settings-scope">
          <span class="st-avatar" aria-hidden="true">{{ initials(scopeName) }}</span>
          <span class="st-scope-text">
            <span class="st-scope-label">{{ scopeLabel }}</span>
            <span class="st-scope-name">{{ scopeName }}</span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 15l5 5 5-5M7 9l5-5 5 5" /></svg>
          <Menu ref="menu" fit :offset="[0, 6]" class="st-popover" data-testid="settings-scope-menu">
            <template v-for="g in orgGroups" :key="g.organization.id">
              <MenuItem :active="target?.scope === 'org' && target.id === g.organization.id" :data-testid="`scope-org-${g.organization.id}`" @click="pick({ scope: 'org', id: g.organization.id })">
                <strong>{{ g.organization.name }}</strong>
                <span class="st-sub">{{ t("settingsModal.organization_settings") }}</span>
              </MenuItem>
              <MenuItem
                v-for="e in g.experiments"
                :key="e.id"
                class="st-indent"
                :active="target?.scope === 'exp' && target.id === e.id"
                :data-testid="`scope-exp-${e.id}`"
                @click="pick({ scope: 'exp', id: e.id })"
              >
                {{ e.name }}
              </MenuItem>
            </template>
            <hr class="st-rule" />
            <MenuItem data-testid="scope-new-organization" @click="menu?.hide(); showCreate = true">{{ t("adminHomePage.new_organization") }}</MenuItem>
            <MenuItem :active="target?.scope === 'clients'" data-testid="scope-clients" @click="pick({ scope: 'clients' })">{{ t("adminHomePage.clients") }}</MenuItem>
            <MenuItem :active="target?.scope === 'members'" data-testid="scope-members" @click="pick({ scope: 'members' })">{{ t("adminHomePage.all_members") }}</MenuItem>
            <MenuItem :active="target?.scope === 'tokens'" data-testid="scope-tokens" @click="pick({ scope: 'tokens' })">{{ t("accessTokens.title") }}</MenuItem>
          </Menu>
        </button>

        <TextInput v-if="sections.length > 1" v-model="query" type="search" size="sm" :placeholder="t('settingsModal.search')" :aria-label="t('settingsModal.search')" />

        <template v-for="{ section: s, header } in visibleSections" :key="s.id">
          <p v-if="header" class="st-group">{{ header }}</p>
          <router-link
            replace
            :to="sectionLocation(s.id)"
            class="st-item"
            :class="{ active: activeSection === s.id }"
            :aria-current="activeSection === s.id ? 'page' : undefined"
            :data-testid="`settings-${s.id}`"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="s.icon" /></svg>
            <span class="st-item-label">{{ s.label }}</span>
            <span v-if="s.count !== undefined" class="st-count">{{ s.count }}</span>
          </router-link>
        </template>
      </nav>

      <section class="st-content" :aria-label="activeLabel">
        <LoadingState v-if="!loaded" fill data-testid="settings-loading" />
        <template v-else>
          <p v-if="dir.loadError.value" class="adm-hint">{{ t("adminHomePage.could_not_load_error", { error: dir.loadError.value }) }}</p>
          <h2 class="st-title">{{ activeLabel }}</h2>
          <OrganizationSettings
            v-if="target?.scope === 'org'"
            :organization-id="target.id"
            :section="activeSection"
            :dir="dir"
          />
          <ExperimentSettings v-else-if="target?.scope === 'exp'" :experiment-id="target.id" :section="activeSection" :key-count="keyCount" :dir="dir" @navigate="goSection" />
          <PartnerClients v-else-if="target?.scope === 'clients'" />
          <AllMembers v-else-if="target?.scope === 'members'" :dir="dir" />
          <AccessTokens v-else-if="target?.scope === 'tokens'" />
        </template>
      </section>
    </div>

    <Modal v-if="showCreate" :title="t('adminHomePage.new_organization2')" @close="showCreate = false">
      <form class="adm-form" @submit.prevent="createOrganization">
        <p class="adm-hint">{{ t("adminHomePage.creating_it_makes_you_its_first") }}</p>
        <TextInput v-model="newName" :placeholder="t('adminHomePage.organization_name_e_g_acme')" autofocus />
        <Button variant="primary" type="submit" :disabled="creating || !newName.trim()">{{ t("adminHomePage.create_organization") }}</Button>
      </form>
    </Modal>
  </Modal>
</template>

<style scoped>
.st-layout {
  display: grid;
  grid-template-columns: 252px minmax(0, 1fr);
  gap: 24px;
  min-height: 100%;
  font-family: var(--mt-sans);
}
.st-nav {
  position: sticky;
  top: 0;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 16px;
  border-right: 1px solid var(--mt-line);
}
.st-scope {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin-bottom: 10px;
  padding: 8px 10px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
  background: var(--mt-card);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.st-scope:hover {
  border-color: var(--mt-accent);
}
.st-avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: var(--mt-radius-xs);
  background: var(--mt-accent);
  color: #fff;
  font-size: var(--mt-fs-sm);
  font-weight: 700;
}
.st-scope-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.st-scope-label {
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--mt-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st-scope-name {
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st-group {
  margin: 14px 0 4px;
  padding: 0 10px;
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--mt-muted);
}
.st-item {
  box-sizing: border-box;
  text-decoration: none;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--mt-radius-sm);
  background: transparent;
  color: var(--mt-muted);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.st-item:hover {
  background: var(--mt-soft);
}
.st-item.active {
  background: var(--mt-accent-soft, var(--mt-soft));
  color: var(--mt-accent);
}
.st-item-label {
  flex: 1;
}
.st-count {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 9px;
  background: var(--mt-line);
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  text-align: center;
}
.st-content {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.st-title {
  margin: 0;
  font-size: var(--mt-fs-xl);
  font-weight: 700;
  letter-spacing: -0.02em;
}
.st-sub {
  display: block;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.st-indent {
  padding-left: 28px;
}
.st-rule {
  margin: 6px 0;
  border: 0;
  border-top: 1px solid var(--mt-line);
}
@media (max-width: 899px) {
  .st-layout { grid-template-columns: minmax(0, 1fr); }
  .st-nav { position: static; padding-right: 0; border-right: 0; border-bottom: 1px solid var(--mt-line); padding-bottom: 12px; }
}
</style>
