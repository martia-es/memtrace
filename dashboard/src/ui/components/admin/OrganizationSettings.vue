<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import { computed, ref } from "vue";
import { useQuasar } from "quasar";
import { useRoute } from "vue-router";
import { settingsLocation } from "../../composables/useSettingsModal";
import "@/styles/admin.css";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { canManageOrg, notifyErrorWith, ROLE_LABEL, type useAdminDirectory, roleTone } from "../../composables/useAdminDirectory";
import { ORG_ICONS } from "../../composables/useSettingsSections";
import Modal from "../Modal.vue";
import MemberList from "./MemberList.vue";
import InviteForm from "./InviteForm.vue";
import OrganizationAppearance from "./OrganizationAppearance.vue";
import OrganizationAiModel from "./OrganizationAiModel.vue";
import OrganizationIdentity from "./OrganizationIdentity.vue";
import ApprovalRulesPanel from "./ApprovalRulesPanel.vue";
import OrganizationRiskPolicy from "./OrganizationRiskPolicy.vue";
import AuditLogPanel from "./AuditLogPanel.vue";
import OrganizationPartners from "./OrganizationPartners.vue";
import { hasPermission } from "../../composables/usePermissions";
import Button from "../Button.vue";
import Pill from "../Pill.vue";
import { t } from "../../i18n";
import EmptyState from "../EmptyState.vue";

/**
 * Contenido de una sección de organización dentro del modal de Settings. El menú, el selector y la sección activa los
 * pone `SettingsModal`; aquí solo se pinta la sección y se avisa al modal cuando hay que ir a otra.
 */
const props = defineProps<{ organizationId: string; section: string; dir: ReturnType<typeof useAdminDirectory> }>();
const route = useRoute();

const api = useIdentityApi();
const $q = useQuasar();
const dir = props.dir;

const organization = computed(() => dir.organizations.value.find((o) => o.id === props.organizationId) ?? null);
const isOrgAdmin = computed(() => (organization.value ? canManageOrg(organization.value) : false));
const orgExperiments = computed(() => dir.experiments.value.filter((e) => e.organizationId === props.organizationId));
const orgMembers = computed(() => dir.membersByOrg[props.organizationId]);
// protección de datos (ADR-084): retención y registro de auditoría, cada uno con su permiso
const canRetention = computed(() => hasPermission(organization.value, "retention:manage"));
const canGovernanceManage = computed(() => hasPermission(organization.value, "governance:manage"));
const canAudit = computed(() => hasPermission(organization.value, "audit:read"));
const tab = computed(() => props.section);
const ICONS = ORG_ICONS;

// ---- nuevo experimento (creación puntual: modal) ----
const showCreate = ref(false);
const serviceName = ref("");
const displayName = ref("");
const description = ref("");
const displayTouched = ref(false);
const creating = ref(false);
function onServiceInput() {
  if (!displayTouched.value) displayName.value = serviceName.value;
}
async function createExperiment() {
  if (!serviceName.value.trim() || !displayName.value.trim()) return;
  creating.value = true;
  try {
    await api.createExperiment(props.organizationId, displayName.value.trim(), serviceName.value.trim(), { description: description.value.trim() });
    serviceName.value = "";
    displayName.value = "";
    description.value = "";
    displayTouched.value = false;
    showCreate.value = false;
    await dir.reload();
  } catch (error) {
    notifyErrorWith($q.notify, t("adminOrganizationPage.could_not_create_experiment"), error);
  } finally {
    creating.value = false;
  }
}

// ---- miembros de la organización ----
async function inviteOrgAdmin({ email }: { email: string }) {
  try {
    await api.addOrgAdmin(props.organizationId, email);
    $q.notify({ message: t("adminOrganizationPage.invitation_sent"), color: "positive", timeout: 2500 });
    await dir.reload();
  } catch (error) {
    notifyErrorWith($q.notify, t("adminOrganizationPage.could_not_invite"), error);
  }
}
</script>

<template>
  <div class="org-settings">
      <p v-if="!organization" class="adm-empty">{{ t("adminOrganizationPage.this_organization_doesn_t_exist_or") }}</p>

      <template v-else-if="organization">
        <p v-if="tab !== 'identity'" class="adm-sub">
          <template v-if="isOrgAdmin">{{ t("adminOrganizationPage.as_org_admin_you_manage_every") }}</template>
          <template v-else>{{ t("adminOrganizationPage.you_have_access_to_the_experiments") }}</template>
        </p>

        <section v-if="tab === 'experiments'" class="adm-card panel">
          <div class="adm-toolbar">
            <div>
              <h3 class="adm-section-title">{{ t("adminOrganizationPage.experiments") }}</h3>
              <p class="adm-hint">{{ t("adminOrganizationPage.an_experiment_is_one_agent_open") }}</p>
            </div>
            <Button variant="primary" v-if="isOrgAdmin" @click="showCreate = true" class="mt-new">{{ t("adminOrganizationPage.new_experiment") }}</Button>
          </div>

          <ul v-if="orgExperiments.length" class="exp-grid">
            <li v-for="e in orgExperiments" :key="e.id">
              <router-link replace class="exp-card" :to="settingsLocation(route.query, { scope: 'exp', id: e.id })" :data-testid="`open-experiment-${e.id}`">
                <div class="exp-head">
                  <span class="exp-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="ICONS.experiments" /></svg>
                  </span>
                  <div class="exp-id">
                    <span class="exp-title">{{ e.name }}</span>
                    <span class="exp-meta mono">{{ e.serviceName }}</span>
                  </div>
                </div>
                <div class="exp-foot">
                  <Pill :tone="roleTone(e.myRole)">{{ ROLE_LABEL[e.myRole] }}</Pill>
                  <span class="exp-open" aria-hidden="true">Open <span class="exp-arrow">→</span></span>
                </div>
              </router-link>
            </li>
          </ul>
          <EmptyState v-else variant="compact" icon="science">
            {{ t("adminOrganizationPage.no_experiments_yet") }}
            <template v-if="isOrgAdmin">{{ t("adminOrganizationPage.create_the_first_one_named_after") + " " }}<span class="mono">service.name</span>.</template>
          </EmptyState>
        </section>

        <section v-if="tab === 'members' && isOrgAdmin" class="panel">
          <div class="adm-card">
            <h3 class="adm-section-title">{{ t("adminOrganizationPage.organization_admins") }}</h3>
            <p class="adm-hint">{{ t("adminOrganizationPage.org_admins_have_access_to_all") }}</p>
            <MemberList :data="orgMembers" />
          </div>
          <InviteForm
            :title="t('adminOrganizationPage.invite_an_org_admin')"
            help="The invited person gets access to every experiment here. If they don't have an account yet, they'll receive an email to sign in with Google or Microsoft."
            @invite="inviteOrgAdmin"
          />
        </section>

        <section v-if="tab === 'approvals' && isOrgAdmin" class="panel">
          <div class="adm-card">
            <h3 class="adm-section-title">{{ t("adminOrganizationPage.approvals_for_prompt_changes") }}</h3>
            <p class="adm-hint">
              {{ t("adminOrganizationPage.decide_which_changes_to_a_prompt") + " " }}<span class="mono">{{ t("adminOrganizationPage.dev") }}</span>{{ t("adminOrganizationPage.a_technical_and_a_business_person") + " " }}<span class="mono">{{ t("adminOrganizationPage.pro") }}</span>.
            </p>
            <ApprovalRulesPanel :scope="{ type: 'organization', id: organizationId }" />
          </div>
        </section>

        <section v-if="tab === 'risk' && organization && isOrgAdmin" class="panel">
          <OrganizationRiskPolicy :organization="organization" :can-classify="canGovernanceManage" :can-edit-retention="canRetention" :can-lower="isOrgAdmin" />
        </section>

        <section v-if="tab === 'data' && organization && isOrgAdmin" class="panel">
          <p class="adm-hint" data-testid="retention-moved">
            {{ t("adminOrganizationPage.trace_retention_is_set_by_risk_level_in") + " " }}<router-link replace :to="settingsLocation(route.query, { scope: 'org', id: organizationId, section: 'risk' })" data-testid="retention-link">{{ t("adminOrganizationPage.risk_retention") }}</router-link>.
          </p>
          <AuditLogPanel v-if="canAudit" :organization="organization" :experiments="orgExperiments" />
        </section>

        <section v-if="tab === 'partners' && organization && isOrgAdmin" class="panel">
          <OrganizationPartners :organization="organization" :experiments="orgExperiments" />
        </section>

        <section v-if="tab === 'ai-model' && organization && isOrgAdmin" class="panel">
          <OrganizationAiModel :organization-id="organization.id" />
        </section>

        <section v-if="tab === 'identity' && organization && isOrgAdmin" class="panel">
          <OrganizationIdentity :organization="organization" :experiments="orgExperiments" />
        </section>

        <section v-if="tab === 'appearance' && organization && isOrgAdmin" class="panel">
          <OrganizationAppearance :organization="organization" :can-manage="isOrgAdmin" @saved="dir.reload" />
        </section>
      </template>

    <Modal v-if="showCreate" :title="t('adminOrganizationPage.new_experiment_agent')" @close="showCreate = false">
      <form class="adm-form" @submit.prevent="createExperiment">
        <p class="adm-hint">
          {{ t("adminOrganizationPage.an_experiment_is_one_agent_it") + " " }}<router-link :to="{ name: 'assistants' }">{{ t("adminOrganizationPage.assistants_catalog") }}</router-link>{{ " " + t("adminOrganizationPage.as_soon_as_you_create_it") + " " }}<span class="mono">service.name</span>{{ " " + t("adminOrganizationPage.must_be_the_same_value_the") + " " }}<span class="mono">MEMTRACE_SERVICE_NAME</span>{{ t("adminOrganizationPage.the_display_name_is_only_for") }}
        </p>
        <TextInput mono v-model="serviceName" :placeholder="t('adminOrganizationPage.service_name_e_g_support_agent')" autofocus @input="onServiceInput" />
        <TextInput v-model="displayName" :placeholder="t('adminOrganizationPage.display_name')" @input="displayTouched = true" />
        <TextInput multiline v-model="description" :rows="2" :placeholder="t('adminOrganizationPage.what_does_this_agent_do_and')" />
        <Button variant="primary" type="submit" :disabled="creating || !serviceName.trim() || !displayName.trim()">{{ t("adminOrganizationPage.create_experiment") }}</Button>
      </form>
    </Modal>
  </div>
</template>

<style scoped>
.org-settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: var(--mt-sans);
}
.panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.adm-toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.adm-section-title {
  margin: 0 0 4px;
  font-size: var(--mt-fs-md);
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  color: var(--mt-ink);
}
.mono {
  font-family: var(--mt-mono);
}
.exp-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}
.exp-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 18px;
  height: 100%;
  padding: 18px 20px;
  border: 1px solid var(--mt-line-2);
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  color: inherit;
  text-decoration: none;
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}
.exp-card::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  height: 3px;
  background: var(--mt-accent);
}
.exp-card:hover {
  transform: translateY(-3px);
  border-color: var(--mt-accent);
  box-shadow: 0 10px 24px -12px color-mix(in srgb, var(--mt-accent) 55%, transparent);
}
.exp-head {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.exp-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  color: #fff;
  background: var(--mt-accent);
}
.exp-id {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.exp-title {
  font-size: var(--mt-fs-read);
  font-weight: 700;
  color: var(--mt-ink);
  overflow-wrap: anywhere;
}
.exp-meta {
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
  overflow-wrap: anywhere;
}
.exp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.exp-open {
  font-size: var(--mt-fs-sm);
  font-weight: 600;
  color: var(--mt-accent);
}
.exp-arrow {
  display: inline-block;
  transition: transform 0.15s ease;
}
.exp-card:hover .exp-arrow {
  transform: translateX(4px);
}
@media (prefers-reduced-motion: reduce) {
  .exp-card, .exp-arrow { transition: none; }
  .exp-card:hover { transform: none; }
}
.adm-empty a {
  color: var(--mt-accent);
}

/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .exp-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
