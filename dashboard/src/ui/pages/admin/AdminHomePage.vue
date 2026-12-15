<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import { computed, ref } from "vue";
import { useQuasar } from "quasar";
import "@/styles/admin.css";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { canManageOrg, initials, notifyErrorWith, useAdminDirectory } from "../../composables/useAdminDirectory";
import PageHeader from "../../components/PageHeader.vue";
import EmptyState from "../../components/EmptyState.vue";
import Modal from "../../components/Modal.vue";
import Button from "../../components/Button.vue";
import Pill from "../../components/Pill.vue";
import { t } from "../../i18n";

/** Nivel 1 del área de admin: las organizaciones. Cada tarjeta lleva a su organización (nivel 2). */
const api = useIdentityApi();
const $q = useQuasar();
const dir = useAdminDirectory();
void dir.load();

const experimentCount = computed(() => {
  const counts = new Map<string, number>();
  for (const e of dir.experiments.value) counts.set(e.organizationId, (counts.get(e.organizationId) ?? 0) + 1);
  return counts;
});

function memberCount(organizationId: string): number {
  const data = dir.membersByOrg[organizationId];
  return data ? data.members.length + data.pendingInvitations.length : 0;
}

const showCreate = ref(false);
const newName = ref("");
const creating = ref(false);
async function createOrganization() {
  if (!newName.value.trim()) return;
  creating.value = true;
  try {
    await api.createOrganization(newName.value.trim());
    newName.value = "";
    showCreate.value = false;
    await dir.reload();
  } catch (error) {
    notifyErrorWith($q.notify, t("adminHomePage.could_not_create_organization"), error);
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <q-page>
    <div class="adm-page">
      <PageHeader :crumbs="[{ label: 'MemTrace' }, { label: 'Admin' }]" icon="M4 5h16v11H9l-5 4z" :title="t('adminHomePage.admin')" />

      <div class="adm-head">
        <div>
          <h2 class="adm-title">{{ t("adminHomePage.organizations") }}</h2>
          <p class="adm-sub">
            {{ t("adminHomePage.an_organization_groups_its_experiments_e") }}
          </p>
        </div>
        <div class="adm-form-row">
          <Button :to="{ name: 'partner-clients' }">{{ t("adminHomePage.clients") }}</Button>
          <Button :to="{ name: 'admin-members' }">{{ t("adminHomePage.all_members") }}</Button>
          <Button variant="primary" @click="showCreate = true" class="mt-new">{{ t("adminHomePage.new_organization") }}</Button>
        </div>
      </div>

      <p v-if="dir.loadError.value" class="adm-hint">{{ t("adminHomePage.could_not_load_error", { error: dir.loadError.value }) }}</p>

      <EmptyState v-else-if="!dir.loading.value && !dir.organizations.value.length" icon="apartment" :title="t('adminHomePage.you_don_t_have_access_to')">
        {{ t("adminHomePage.create_an_organization_to_get_started") }}
      </EmptyState>

      <ul v-else class="org-grid">
        <li v-for="o in dir.organizations.value" :key="o.id">
          <router-link class="org-card" :to="{ name: 'admin-organization', params: { organizationId: o.id } }">
            <div class="adm-avatar big">{{ initials(o.name) }}</div>
            <div class="org-main">
              <span class="org-name">{{ o.name }}</span>
              <span class="org-stats">
                {{ t("adminHomePage.count_experiment_s", { count: experimentCount.get(o.id) ?? 0 }) }}
                <template v-if="canManageOrg(o)"> · {{ t('adminHomePage.count_member_s', { count: memberCount(o.id) }) }}</template>
              </span>
            </div>
            <Pill tone="accent" v-if="canManageOrg(o)">{{ t("adminHomePage.org_admin") }}</Pill>
            <Pill v-else>{{ t("adminHomePage.via_experiment") }}</Pill>
            <span class="chevron" aria-hidden="true">›</span>
          </router-link>
        </li>
      </ul>
    </div>

    <Modal v-if="showCreate" :title="t('adminHomePage.new_organization2')" @close="showCreate = false">
      <form class="adm-form" @submit.prevent="createOrganization">
        <p class="adm-hint">{{ t("adminHomePage.creating_it_makes_you_its_first") }}</p>
        <TextInput v-model="newName" :placeholder="t('adminHomePage.organization_name_e_g_acme')" autofocus />
        <Button variant="primary" type="submit" :disabled="creating || !newName.trim()">{{ t("adminHomePage.create_organization") }}</Button>
      </form>
    </Modal>
  </q-page>
</template>

<style scoped>
.org-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}
.org-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.15s ease;
}
.org-card:hover {
  box-shadow: inset 3px 0 0 var(--mt-accent);
}
.org-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.org-name {
  font-size: 14px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.org-stats {
  font-size: 12px;
  color: var(--mt-muted);
}
.chevron {
  color: var(--mt-muted);
  font-size: 18px;
}

/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .org-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
