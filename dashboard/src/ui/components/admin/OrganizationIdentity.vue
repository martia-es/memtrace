<script setup lang="ts">
import TextInput from "@/ui/components/TextInput.vue";
import Select from "../Select.vue";
import { computed, reactive, ref } from "vue";
import { useQuasar } from "quasar";
import type { ExperimentDto, OrganizationDto } from "@/application/identity-api";
import { useAsync } from "../../composables/useAsync";
import { formatDate, notifyErrorWith, ROLE_LABEL, roleTone } from "../../composables/useAdminDirectory";
import { useIdentityApi } from "../../composables/useIdentityApi";
import ErrorBanner from "../ErrorBanner.vue";
import Button from "../Button.vue";
import Pill from "../Pill.vue";
import SegmentedControl from "../SegmentedControl.vue";
import DataTable from "../DataTable.vue";
import { t } from "../../i18n";
import { tr, lazyMessages } from "../../../domain/translate";

/**
 * Identidad externa de la organización (ADR-052): qué grupo de tu proveedor (Entra ID, Okta, SailPoint…) da qué rol, y
 * el acceso SCIM para que ese proveedor dé de alta y de baja sin esperar al login. Solo org_admin.
 */
const props = defineProps<{ organization: OrganizationDto; experiments: ExperimentDto[] }>();

const api = useIdentityApi();
const $q = useQuasar();
const state = useAsync((signal) => api.getOrganizationIdentity(props.organization.id, signal));
void state.run();

const identity = computed(() => state.data.value);
const experimentName = (id: string | null) => (id === null ? t("organizationIdentity.whole_organization") : (props.experiments.find((e) => e.id === id)?.name ?? t("organizationIdentity.unknown_experiment")));

// Los roles que se pueden dar: de organización si el destino es toda la organización, de experimento si es uno concreto.
const ORG_ROLES = ["org_admin"];
const EXPERIMENT_ROLES = ["technical", "business"];

const form = reactive({ externalGroup: "", target: "" as string, role: ORG_ROLES[0]! });
const roleOptions = computed(() => (form.target === "" ? ORG_ROLES : EXPERIMENT_ROLES));
function onTargetChange() {
  form.role = roleOptions.value[0]!;
}
const adding = ref(false);

const view = ref<"rules" | "scim">("rules");
const viewOptions = computed(() => [
  { value: "rules", label: t("organizationIdentity.tab_group_roles"), testid: "identity-tab-rules" },
  { value: "scim", label: t("organizationIdentity.tab_scim"), testid: "identity-tab-scim" },
]);
const provider = ref<"entra" | "okta">("entra");
const providerOptions = [
  { value: "entra", label: "Entra ID", testid: "provider-entra" },
  { value: "okta", label: "Okta", testid: "provider-okta" },
];

async function addMapping() {
  if (!form.externalGroup.trim()) return;
  adding.value = true;
  try {
    await api.createExternalMapping(props.organization.id, { externalGroup: form.externalGroup.trim(), experimentId: form.target || null, role: form.role });
    form.externalGroup = "";
    await state.run();
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationIdentity.could_not_add_the_mapping"), error);
  } finally {
    adding.value = false;
  }
}

async function removeMapping(id: string) {
  try {
    await api.deleteExternalMapping(props.organization.id, id);
    await state.run();
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationIdentity.could_not_remove_the_mapping"), error);
  }
}

const claim = ref("");
const claimTouched = ref(false);
const claimValue = computed({
  get: () => (claimTouched.value ? claim.value : (identity.value?.groupsClaim ?? "groups")),
  set: (v: string) => {
    claim.value = v;
    claimTouched.value = true;
  },
});
async function saveClaim() {
  if (!claimValue.value.trim()) return;
  try {
    await api.setGroupsClaim(props.organization.id, claimValue.value.trim());
    claimTouched.value = false;
    await state.run();
    $q.notify({ message: t("organizationIdentity.saved"), color: "positive", timeout: 1800 });
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationIdentity.could_not_save_the_claim"), error);
  }
}

const newToken = ref<string | null>(null);
async function createToken() {
  try {
    newToken.value = (await api.createScimToken(props.organization.id)).plaintext;
    await state.run();
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationIdentity.could_not_create_the_token"), error);
  }
}
async function revokeToken(id: string) {
  try {
    await api.revokeScimToken(props.organization.id, id);
    await state.run();
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationIdentity.could_not_revoke_the_token"), error);
  }
}
function copy(text: string) {
  void navigator.clipboard?.writeText(text);
  $q.notify({ message: t("organizationIdentity.copied"), timeout: 1200, position: "bottom" });
}
const ROLE_DESCRIPTION: Record<string, string> = lazyMessages({
  org_admin: "organizationIdentity.invites_people_creates_experiments_and_m",
  technical: "organizationIdentity.full_technical_work_span_traces_curation",
  business: "organizationIdentity.read_only_dashboard_conversations_metric",
});
const roleDescription = computed(() => ROLE_DESCRIPTION[form.role] ?? "");

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const groupHint = computed(() => {
  const value = form.externalGroup.trim();
  if (!value) return "";
  if (GUID.test(value)) return t("organizationIdentity.looks_like_an_entra_id_object");
  if (/\s/.test(value)) return t("organizationIdentity.contains_spaces_entra_id_sends_an");
  return t("organizationIdentity.make_sure_it_is_exactly_what");
});

const previewGroup = computed(() => form.externalGroup.trim());
const previewTarget = computed(() => experimentName(form.target || null));

// SCIM solo funciona si el proveedor llega a la URL: necesita una dirección pública con HTTPS.
const scimUnreachable = computed(() => {
  const raw = identity.value?.scimBaseUrl;
  if (!raw) return false;
  try {
    const url = new URL(raw);
    const local = url.hostname === "localhost" || url.hostname === "0.0.0.0" || url.hostname.startsWith("127.") || !url.hostname.includes(".");
    return local || url.protocol !== "https:";
  } catch {
    return false;
  }
});

const targetOptions = computed(() => [{ label: t("organizationIdentity.whole_organization"), value: "" }, ...props.experiments.map((e) => ({ label: e.name, value: e.id }))]);
const roleSelectOptions = computed(() => roleOptions.value.map((r) => ({ label: ROLE_LABEL[r] ?? r, value: r })));
</script>

<template>
  <ErrorBanner v-if="state.error.value" :error="state.error.value" @retry="state.run()" />
  <div v-else-if="!identity" class="adm-hint">{{ t("organizationIdentity.loading") }}</div>
  <div v-else class="identity" data-testid="organization-identity">
    <p class="adm-hint">{{ t("organizationIdentity.intro") }}</p>
    <SegmentedControl v-model="view" tabs class="views" :options="viewOptions" />

    <template v-if="view === 'rules'">
      <section class="adm-card">
        <div class="head">
          <h3 class="adm-section-title">{{ t("organizationIdentity.new_rule") }}</h3>
          <span class="adm-hint">{{ t("organizationIdentity.applies_next_sign_in") }}</span>
        </div>
        <form class="form" @submit.prevent="addMapping">
          <div class="field">
            <label class="label" for="mapping-group">{{ t("organizationIdentity.which_group") }}</label>
            <TextInput id="mapping-group" v-model="form.externalGroup" mono :placeholder="t('organizationIdentity.paste_the_group_id')" data-testid="mapping-group" />
            <p v-if="groupHint" class="adm-hint" data-testid="group-hint">{{ groupHint }}</p>
            <div class="where">
              <div class="row">
                <span class="label">{{ t("organizationIdentity.where_do_i_find_it") }}</span>
                <SegmentedControl v-model="provider" size="sm" :options="providerOptions" />
              </div>
              <p class="adm-hint" data-testid="where-help">{{ provider === "entra" ? t("organizationIdentity.where_entra") : t("organizationIdentity.where_okta") }}</p>
            </div>
          </div>

          <div class="pair">
            <div class="field">
              <span class="label">{{ t("organizationIdentity.where") }}</span>
              <Select v-model="form.target" :options="targetOptions" :aria-label="t('organizationIdentity.applies_to')" data-testid="mapping-target" @update:model-value="onTargetChange" />
              <p class="adm-hint">{{ t("organizationIdentity.where_help") }}</p>
            </div>
            <div class="field">
              <span class="label">{{ t("organizationIdentity.what_can_they_do") }}</span>
              <Select v-model="form.role" :options="roleSelectOptions" :aria-label="t('organizationIdentity.role')" data-testid="mapping-role" />
              <p v-if="roleDescription" class="adm-hint" data-testid="role-description">{{ roleDescription }}</p>
            </div>
          </div>

          <div class="submit">
            <p class="adm-hint" data-testid="mapping-preview">
              {{ t("organizationIdentity.everyone_in") + " " }}<strong :class="{ mono: previewGroup }">{{ previewGroup || t("organizationIdentity.this_group") }}</strong>{{ " " + t("organizationIdentity.will_get") + " " }}<strong>{{ ROLE_LABEL[form.role] }}</strong>{{ " " + t("organizationIdentity.in") + " " }}<strong>{{ previewTarget }}</strong>.
            </p>
            <Button variant="primary" type="submit" :disabled="adding || !form.externalGroup.trim()" data-testid="add-mapping">{{ t("organizationIdentity.add_rule") }}</Button>
          </div>
        </form>
      </section>

      <section class="rules">
        <h3 class="adm-section-title">{{ t("organizationIdentity.your_rules") }}</h3>
        <DataTable v-if="identity.mappings.length" density="sm" data-testid="mappings">
          <thead>
            <tr><th>{{ t("organizationIdentity.group_id") }}</th><th>{{ t("organizationIdentity.col_where") }}</th><th>{{ t("organizationIdentity.role") }}</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="m in identity.mappings" :key="m.id">
              <td class="mono">{{ m.externalGroup }}</td>
              <td>{{ experimentName(m.experimentId) }}</td>
              <td><Pill :tone="roleTone(m.role)">{{ ROLE_LABEL[m.role] }}</Pill></td>
              <td class="num"><Button variant="danger" size="sm" data-testid="remove-mapping" @click="removeMapping(m.id)">{{ t("organizationIdentity.remove") }}</Button></td>
            </tr>
          </tbody>
        </DataTable>
        <p v-else class="adm-hint" data-testid="no-mappings">{{ t("organizationIdentity.no_mappings_yet_access_is_only") }}</p>
        <p class="adm-hint">{{ t("organizationIdentity.hand_roles_never_changed") }}</p>
      <details class="advanced">
        <summary>{{ t("organizationIdentity.advanced_where_the_token_carries_the") }}</summary>
        <div class="row">
          <label class="adm-hint" for="claim">{{ t("organizationIdentity.claim_name") }}</label>
          <TextInput mono class="claim" id="claim" v-model="claimValue" data-testid="groups-claim" />
          <Button size="sm" :disabled="!claimTouched" @click="saveClaim">{{ t("organizationIdentity.save") }}</Button>
        </div>
        <p class="adm-hint">
          {{ t("organizationIdentity.leave") + " " }}<span class="mono">groups</span>{{ " " + t("organizationIdentity.for_entra_id_and_okta_use") + " " }}<span class="mono">roles</span>{{ " " + t("organizationIdentity.if_you_use_entra_app_roles") }}
        </p>
      </details>
      </section>
    </template>

    <section v-else class="adm-card">
      <h3 class="adm-section-title">{{ t("organizationIdentity.automatic_provisioning_scim") + " " }}<span class="optional">{{ t("organizationIdentity.optional") }}</span></h3>
      <p class="adm-hint">
        {{ t("organizationIdentity.without_scim_role_changes_apply_the") }}
      </p>
      <ol class="steps adm-hint">
        <li>{{ t("organizationIdentity.create_a_token_below_and_copy") }}</li>
        <li>{{ t("organizationIdentity.in_your_provider_create_a_provisioning") }}</li>
        <li>{{ t("organizationIdentity.the_scim") + " " }}<span class="mono">userName</span>{{ " " + t("organizationIdentity.must_be_the_email_people_sign") }}</li>
      </ol>
      <p v-if="scimUnreachable" class="adm-hint warn" data-testid="scim-warning">
        {{ t("organizationIdentity.your_identity_provider_cannot_reach_this") }}
      </p>
      <div class="row">
        <span class="adm-hint">{{ t("organizationIdentity.base_url") }}</span>
        <code class="mono" data-testid="scim-url">{{ identity.scimBaseUrl }}</code>
        <Button size="sm" @click="copy(identity.scimBaseUrl)">{{ t("organizationIdentity.copy") }}</Button>
      </div>

      <div v-if="newToken" class="adm-card fresh" data-testid="new-token">
        <p class="adm-hint">{{ t("organizationIdentity.copy_this_token_now_it_is") }}</p>
        <div class="row"><code class="mono">{{ newToken }}</code><Button size="sm" @click="copy(newToken)">{{ t("organizationIdentity.copy") }}</Button></div>
      </div>

      <ul v-if="identity.scimTokens.length" class="adm-list" data-testid="tokens">
        <li v-for="tok in identity.scimTokens" :key="tok.id" class="adm-item">
          <div class="adm-item-main">
            <span class="adm-item-title mono">{{ tok.tokenPrefix }}…</span>
            <span class="adm-item-meta">{{ tr("organizationIdentity.created_created_last_used_used", { created: formatDate(tok.createdAt), used: formatDate(tok.lastUsedAt) }) }}</span>
          </div>
          <Button variant="danger" size="sm" data-testid="revoke-token" @click="revokeToken(tok.id)">{{ t("organizationIdentity.revoke") }}</Button>
        </li>
      </ul>
      <div><Button variant="primary" data-testid="create-token" @click="createToken">{{ t("organizationIdentity.create_scim_token") }}</Button></div>
    </section>
  </div>
</template>

<style scoped>
.identity {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.claim {
  max-width: 220px;
}
.fresh {
  border-color: var(--mt-accent);
}
.mono {
  font-family: var(--mt-mono);
}
.views {
  align-self: flex-start;
}
.head,
.submit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.head {
  margin-bottom: 14px;
}
.submit {
  padding-top: 12px;
  border-top: 1px solid var(--mt-line-2);
}
.submit p {
  margin: 0;
}
.pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
}
.where {
  margin-top: 4px;
  padding: 8px 12px;
  border-radius: var(--mt-radius-sm);
  background: var(--mt-soft);
}
.where .row {
  margin-top: 0;
}
.where p {
  margin: 6px 0 0;
}
.rules {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.advanced {
  font-size: var(--mt-fs-md);
  color: var(--mt-muted);
}
.advanced summary {
  cursor: pointer;
  color: var(--mt-accent);
}
.steps {
  margin: 10px 0 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.label {
  font-size: var(--mt-fs-md);
  font-weight: 600;
}
.optional {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: var(--mt-radius-sm);
  background: var(--mt-soft);
  font-weight: 500;
  text-transform: none;
  letter-spacing: 0;
}
.warn {
  margin-top: 8px;
  color: var(--mt-warn-ink);
}
code {
  word-break: break-all;
}
</style>
