<script setup lang="ts">
import { computed } from "vue";
import { useQuasar } from "quasar";
import "@/styles/admin.css";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { hasPermission } from "../../composables/usePermissions";
import { canManageExperiment, canUseApiKeys, notifyErrorWith, ROLE_LABEL, type useAdminDirectory, roleTone } from "../../composables/useAdminDirectory";
import ScoreConfigsPanel from "../ScoreConfigsPanel.vue";
import MemberList from "./MemberList.vue";
import InviteForm from "./InviteForm.vue";
import ExperimentApiKeys from "./ExperimentApiKeys.vue";
import ApprovalRulesPanel from "./ApprovalRulesPanel.vue";
import ExperimentExport from "./ExperimentExport.vue";
import Button from "../Button.vue";
import Pill from "../Pill.vue";
import { t } from "../../i18n";

/**
 * Contenido de una sección de experimento dentro del modal de Settings, en el orden en que se configura un agente:
 * Connect (qué poner en el agente) → API keys (la credencial) → Members → Score configs (qué se evalúa) → Approvals → Export.
 * El menú y la sección activa los pone `SettingsModal`; `keyCount` lo calcula él porque también lo muestra el menú.
 */
const props = defineProps<{ experimentId: string; section: string; keyCount: number | null; dir: ReturnType<typeof useAdminDirectory> }>();
const emit = defineEmits<{ navigate: [section: string] }>();

const api = useIdentityApi();
const $q = useQuasar();
const dir = props.dir;

const experiment = computed(() => dir.experiments.value.find((e) => e.id === props.experimentId) ?? null);
const canManage = computed(() => (experiment.value ? canManageExperiment(experiment.value) : false));
const canKeys = computed(() => (experiment.value ? canUseApiKeys(experiment.value) : false));
const canScoreConfigs = computed(() => hasPermission(experiment.value, "scoreconfig:manage"));
const canApprovals = computed(() => hasPermission(experiment.value, "approval:manage"));
const canExport = computed(() => hasPermission(experiment.value, "data:export"));
const members = computed(() => dir.membersByExperiment[props.experimentId]);
const tab = computed(() => props.section);

const envTemplate = computed(
  () => `MEMTRACE_SERVICE_NAME="${experiment.value?.serviceName ?? ""}"
MEMTRACE_OTLP_PROTOCOL="http"
MEMTRACE_OTLP_ENDPOINT="${window.location.origin}/api/v1/ingest"
MEMTRACE_OTLP_HEADERS="Authorization=Bearer <your-api-key>"
MEMTRACE_CAPTURE_CONTENT="true"`,
);
function copyTemplate() {
  void navigator.clipboard.writeText(envTemplate.value);
  $q.notify({ message: t("adminExperimentPage.copied"), timeout: 1200, position: "bottom" });
}

async function inviteMember({ email, role }: { email: string; role: string }) {
  try {
    await api.addExperimentMember(props.experimentId, email, role);
    $q.notify({ message: t("adminExperimentPage.invitation_sent"), color: "positive", timeout: 2500 });
    await dir.reload();
  } catch (error) {
    notifyErrorWith($q.notify, t("adminExperimentPage.could_not_invite"), error);
  }
}

const MEMBER_ROLE_OPTIONS = [
  { get label() { return t("adminExperimentPage.technical_curates_reviews_rubrics_datase"); }, value: "technical" },
  { get label() { return t("adminExperimentPage.business_sees_the_dashboard_and_labels"); }, value: "business" },
];
</script>

<template>
  <div class="exp-settings">
      <p v-if="!experiment" class="adm-empty">{{ t("adminExperimentPage.this_experiment_doesn_t_exist_or") }}</p>

      <template v-else-if="experiment">
        <div class="summary adm-card">
          <div class="summary-item">
            <span class="summary-label">{{ t("adminExperimentPage.service_name") }}</span>
            <span class="mono">{{ experiment.serviceName }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">{{ t("adminExperimentPage.your_role") }}</span>
            <Pill :tone="roleTone(experiment.myRole)">{{ ROLE_LABEL[experiment.myRole] }}</Pill>
          </div>
          <Button class="push" size="sm" :to="{ name: 'conversations', params: { experimentId: experiment.id } }">{{ t("adminExperimentPage.open_traces") }}</Button>
        </div>

        <section v-if="tab === 'connect'" class="panel">
          <p class="adm-sub">{{ t("adminExperimentPage.three_steps_to_start_sending_traces") }}</p>
          <ol class="adm-steps">
            <li class="adm-step">
              <span class="adm-step-num">1</span>
              <div class="adm-step-body">
                <h4 class="adm-step-title">{{ t("adminExperimentPage.create_an_api_key") }}</h4>
                <p class="adm-hint">
                  {{ keyCount ? `This experiment has ${keyCount} active key(s).` : "The agent needs a key to prove which experiment its traces belong to." }}
                </p>
                <Button variant="primary" size="sm" @click="emit('navigate', 'keys')">{{ keyCount ? t("adminExperimentPage.manage_api_keys") : t("adminExperimentPage.create_api_key") }}</Button>
                <p v-if="!canKeys && !keyCount" class="adm-hint">{{ t("adminExperimentPage.only_technical_profiles_and_organization") }}</p>
              </div>
            </li>
            <li class="adm-step">
              <span class="adm-step-num">2</span>
              <div class="adm-step-body">
                <h4 class="adm-step-title">{{ t("adminExperimentPage.set_these_variables_in_your_agent") }}</h4>
                <p class="adm-hint">{{ t("adminExperimentPage.replace") + " " }}<span class="adm-code">&lt;your-api-key&gt;</span>{{ " " + t("adminExperimentPage.with_the_key_from_step_1") }}</p>
                <div class="adm-snippet">
                  <pre>{{ envTemplate }}</pre>
                  <Button @click="copyTemplate">{{ t("adminExperimentPage.copy") }}</Button>
                </div>
              </div>
            </li>
            <li class="adm-step">
              <span class="adm-step-num">3</span>
              <div class="adm-step-body">
                <h4 class="adm-step-title">{{ t("adminExperimentPage.run_your_agent") }}</h4>
                <p class="adm-hint">{{ t("adminExperimentPage.its_traces_appear_in_this_experiment") }}</p>
              </div>
            </li>
          </ol>
        </section>

        <section v-if="tab === 'keys'" class="panel">
          <p class="adm-sub">{{ t("adminExperimentPage.credentials_that_let_an_agent_write") }}</p>
          <ExperimentApiKeys :experiment="experiment" :can-manage="canKeys" />
        </section>

        <section v-if="tab === 'score-configs'" class="panel">
          <p class="adm-sub">
            {{ t("adminExperimentPage.a_score_config_is_a_rubric") }}
          </p>
          <ScoreConfigsPanel :experiment-id="experiment.id" :can-manage="canScoreConfigs" />
        </section>

        <section v-if="tab === 'approvals' && canApprovals" class="panel">
          <div class="adm-card">
            <h3 class="adm-section-title">{{ t("adminExperimentPage.approvals_for_this_agent_s_prompts") }}</h3>
            <p class="adm-hint">{{ t("adminExperimentPage.extra_review_for_the_prompts_of") }}</p>
            <ApprovalRulesPanel :scope="{ type: 'experiment', id: experiment.id }" />
          </div>
        </section>

        <section v-if="tab === 'export' && canExport" class="panel">
          <ExperimentExport :experiment="experiment" />
        </section>

        <section v-if="tab === 'members' && canManage" class="panel">
          <div class="adm-card">
            <h3 class="adm-section-title">{{ t("adminExperimentPage.who_can_access_this_experiment") }}</h3>
            <p class="adm-hint">{{ t("adminExperimentPage.technical_profiles_curate_the_reviews_an") }}</p>
            <MemberList :data="members" />
          </div>
          <InviteForm
            :title="t('adminExperimentPage.invite_someone_to_this_experiment')"
            help="If the person doesn't have an account yet, they'll receive an email to sign in with Google or Microsoft."
            :role-options="MEMBER_ROLE_OPTIONS"
            @invite="inviteMember"
          />
        </section>
      </template>
  </div>
</template>

<style scoped>
.summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 20px;
  padding: 14px 18px;
}
.summary-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--mt-fs-md);
}
.summary-label {
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--mt-muted);
}

.exp-settings {
  display: flex;
  flex-direction: column;
  gap: 18px;
  font-family: var(--mt-sans);
}
/* el modal ya es una superficie blanca: la sección no repite el fondo */
.panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.panel > .adm-card {
  padding: 0;
}
.adm-step-body > :deep(button),
.adm-step-body > :deep(a) {
  align-self: flex-start;
}
.mono {
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-md);
}
.adm-section-title {
  margin: 0 0 4px;
  font-size: var(--mt-fs-md);
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  color: var(--mt-ink);
}
.adm-empty a {
  color: var(--mt-accent);
}
.push { margin-left: auto; }
</style>
