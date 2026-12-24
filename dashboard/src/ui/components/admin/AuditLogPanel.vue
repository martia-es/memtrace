<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useQuasar } from "quasar";
import type { AuditEntryDto } from "@contract";
import type { ExperimentDto, OrganizationDto } from "@/application/identity-api";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { formatDate, notifyErrorWith } from "../../composables/useAdminDirectory";
import Button from "../Button.vue";
import DataTable from "../DataTable.vue";
import FormField from "../FormField.vue";
import { t } from "../../i18n";
import { describeApiError } from "@/application/describe-api-error";
import { ApiError } from "@/application/trace-api";
import EmptyState from "../EmptyState.vue";

/**
 * Registro de auditoría de la organización (ADR-084): quién abrió el contenido de una traza o conversación, quién exportó datos y
 * quién cambió accesos o configuración. Solo identificadores, nunca el contenido. Solo con `audit:read`.
 */
const props = defineProps<{ organization: OrganizationDto; experiments: ExperimentDto[] }>();

const api = useIdentityApi();
const $q = useQuasar();

const ACTIONS: { value: string; label: string }[] = [
  { value: "", get label() { return t("auditLogPanel.everything"); } },
  { value: "trace.view", get label() { return t("auditLogPanel.opened_a_trace"); } },
  { value: "conversation.view", get label() { return t("auditLogPanel.opened_a_conversation"); } },
  { value: "data.export", get label() { return t("auditLogPanel.exported_data"); } },
  { value: "retention.update", get label() { return t("auditLogPanel.changed_retention"); } },
  { value: "retention.purge", get label() { return t("auditLogPanel.deleted_expired_traces"); } },
  { value: "member.add", get label() { return t("auditLogPanel.added_a_member"); } },
  { value: "apikey.create", get label() { return t("auditLogPanel.created_an_api_key"); } },
  { value: "apikey.revoke", get label() { return t("auditLogPanel.revoked_an_api_key"); } },
  { value: "alert.create", get label() { return t("auditLogPanel.created_an_alert"); } },
  { value: "alert.update", get label() { return t("auditLogPanel.changed_an_alert"); } },
  { value: "alert.delete", get label() { return t("auditLogPanel.deleted_an_alert"); } },
  { value: "budget.update", get label() { return t("auditLogPanel.set_the_cost_budget"); } },
  { value: "budget.delete", get label() { return t("auditLogPanel.removed_the_cost_budget"); } },
  { value: "incident.create", get label() { return t("auditLogPanel.opened_an_incident"); } },
  { value: "incident.update", get label() { return t("auditLogPanel.changed_an_incident"); } },
  { value: "incident_recipients.update", get label() { return t("auditLogPanel.changed_incident_recipients"); } },
  { value: "drift_recipients.update", get label() { return t("auditLogPanel.changed_drift_recipients"); } },
  { value: "model_match.update", get label() { return t("auditLogPanel.decided_an_arena_match_for_a"); } },
  { value: "approval_exemption.grant", get label() { return t("auditLogPanel.exempted_an_agent_from_an_approval"); } },
  { value: "approval_exemption.revoke", get label() { return t("auditLogPanel.brought_back_an_approval_rule_for"); } },
  { value: "risk.classify", get label() { return t("auditLogPanel.classified_the_risk_of_an_agent"); } },
  { value: "partnership.create", get label() { return t("auditLogPanel.added_a_partner"); } },
  { value: "partnership.revoke", get label() { return t("auditLogPanel.ended_a_partnership"); } },
  { value: "partner_grant.create", get label() { return t("auditLogPanel.granted_a_partner_access"); } },
  { value: "partner_grant.revoke", get label() { return t("auditLogPanel.removed_a_partner_access"); } },
  { value: "partner.access", get label() { return t("auditLogPanel.a_partner_entered_an_experiment"); } },
  { value: "sso.update", get label() { return t("auditLogPanel.action_sso_update"); } },
  { value: "sso_mapping.create", get label() { return t("auditLogPanel.action_sso_mapping_create"); } },
  { value: "sso_mapping.delete", get label() { return t("auditLogPanel.action_sso_mapping_delete"); } },
  { value: "scim_token.create", get label() { return t("auditLogPanel.action_scim_token_create"); } },
  { value: "scim_token.revoke", get label() { return t("auditLogPanel.action_scim_token_revoke"); } },
  { value: "scim_user.create", get label() { return t("auditLogPanel.action_scim_user_create"); } },
  { value: "scim_user.update", get label() { return t("auditLogPanel.action_scim_user_update"); } },
  { value: "scim_user.delete", get label() { return t("auditLogPanel.action_scim_user_delete"); } },
  { value: "scim_group.create", get label() { return t("auditLogPanel.action_scim_group_create"); } },
  { value: "scim_group.update", get label() { return t("auditLogPanel.action_scim_group_update"); } },
  { value: "scim_group.delete", get label() { return t("auditLogPanel.action_scim_group_delete"); } },
  { value: "token.create", get label() { return t("auditLogPanel.action_token_create"); } },
  { value: "token.revoke", get label() { return t("auditLogPanel.action_token_revoke"); } },
  { value: "deployment_access.grant", get label() { return t("auditLogPanel.action_deployment_access_grant"); } },
  { value: "deployment_access.revoke", get label() { return t("auditLogPanel.action_deployment_access_revoke"); } },
  { value: "connection.declare", get label() { return t("auditLogPanel.action_connection_declare"); } },
  { value: "connection.decide", get label() { return t("auditLogPanel.action_connection_decide"); } },
  { value: "connection.delete", get label() { return t("auditLogPanel.action_connection_delete"); } },
  { value: "assistant.update", get label() { return t("auditLogPanel.action_assistant_update"); } },
  { value: "approval_rule.update", get label() { return t("auditLogPanel.action_approval_rule_update"); } },
  { value: "approval_rule.delete", get label() { return t("auditLogPanel.action_approval_rule_delete"); } },
  { value: "approval.request", get label() { return t("auditLogPanel.action_approval_request"); } },
  { value: "approval.decide", get label() { return t("auditLogPanel.action_approval_decide"); } },
  { value: "approval.cancel", get label() { return t("auditLogPanel.action_approval_cancel"); } },
  { value: "approval.execute", get label() { return t("auditLogPanel.action_approval_execute"); } },
  { value: "approval.add_approver", get label() { return t("auditLogPanel.action_approval_add_approver"); } },
  { value: "deployment.create", get label() { return t("auditLogPanel.action_deployment_create"); } },
  { value: "deployment.update", get label() { return t("auditLogPanel.action_deployment_update"); } },
  { value: "deployment.delete", get label() { return t("auditLogPanel.action_deployment_delete"); } },
  { value: "deployment.run", get label() { return t("auditLogPanel.action_deployment_run"); } },
  { value: "prompt_version.publish", get label() { return t("auditLogPanel.action_prompt_version_publish"); } },
  { value: "prompt_version.delete", get label() { return t("auditLogPanel.action_prompt_version_delete"); } },
  { value: "prompt_tag.move", get label() { return t("auditLogPanel.action_prompt_tag_move"); } },
  { value: "prompt_tag.delete", get label() { return t("auditLogPanel.action_prompt_tag_delete"); } },
  { value: "prompt_policy.update", get label() { return t("auditLogPanel.action_prompt_policy_update"); } },
  { value: "prompt_policy.delete", get label() { return t("auditLogPanel.action_prompt_policy_delete"); } },
  { value: "evaluator_target.update", get label() { return t("auditLogPanel.action_evaluator_target_update"); } },
  { value: "evaluator_target.delete", get label() { return t("auditLogPanel.action_evaluator_target_delete"); } },
  { value: "dataset.delete", get label() { return t("auditLogPanel.action_dataset_delete"); } },
  { value: "dataset_item.delete", get label() { return t("auditLogPanel.action_dataset_item_delete"); } },
  { value: "dataset.generate", get label() { return t("auditLogPanel.action_dataset_generate"); } },
  { value: "llm_settings.update", get label() { return t("auditLogPanel.action_llm_settings_update"); } },
  { value: "lesson.draft", get label() { return t("auditLogPanel.action_lesson_draft"); } },
  { value: "llm_settings.delete", get label() { return t("auditLogPanel.action_llm_settings_delete"); } },
  { value: "dataset_folder.delete", get label() { return t("auditLogPanel.action_dataset_folder_delete"); } },
  { value: "report.delete", get label() { return t("auditLogPanel.action_report_delete"); } },
  { value: "custom_metric.delete", get label() { return t("auditLogPanel.action_custom_metric_delete"); } },
  { value: "annotation.delete", get label() { return t("auditLogPanel.action_annotation_delete"); } },
  { value: "user_feedback.delete", get label() { return t("auditLogPanel.action_user_feedback_delete"); } },
  { value: "audit.export", get label() { return t("auditLogPanel.action_audit_export"); } },
  { value: "export.completed", get label() { return t("auditLogPanel.action_export_completed"); } },
];
const LABEL = new Proxy({} as Record<string, string>, { get: (_target, key) => ACTIONS.find((a) => a.value === key)?.label });

const action = ref("");
const experimentId = ref("");
const items = ref<AuditEntryDto[]>([]);
const nextCursor = ref<string | null>(null);
const loading = ref(false);
const loaded = ref(false);

const experimentName = computed(() => new Map(props.experiments.map((e) => [e.id, e.name])));

async function load(more = false) {
  loading.value = true;
  try {
    const page = await api.listAuditLog(props.organization.id, {
      action: action.value || undefined,
      experimentId: experimentId.value || undefined,
      cursor: more ? (nextCursor.value ?? undefined) : undefined,
      limit: 50,
    });
    items.value = more ? [...items.value, ...page.items] : page.items;
    nextCursor.value = page.nextCursor;
  } catch (error) {
    notifyErrorWith($q.notify, t("auditLogPanel.could_not_load_the_audit_log"), error);
  } finally {
    loading.value = false;
    loaded.value = true;
  }
}
onMounted(() => load());
watch([action, experimentId], () => load());

// `to` es inclusivo para quien lo escribe: se descarga hasta el final de ese día
const day = (d: Date) => d.toISOString().slice(0, 10);
const from = ref(day(new Date(Date.now() - 7 * 86_400_000)));
const to = ref(day(new Date()));
const range = computed(() => ({ from: `${from.value}T00:00:00.000Z`, to: new Date(new Date(`${to.value}T00:00:00.000Z`).getTime() + 86_400_000).toISOString() }));
const checking = ref(false);
const exportError = ref<string | null>(null);
const ready = ref<{ rows: number; url: string } | null>(null);
watch([from, to], () => (ready.value = null));

async function prepare() {
  checking.value = true;
  exportError.value = null;
  ready.value = null;
  try {
    const { rows } = await api.previewAuditExport(props.organization.id, range.value);
    ready.value = { rows, url: api.auditExportUrl(props.organization.id, range.value) };
  } catch (e) {
    const fields = e instanceof ApiError && e.status === 400 ? Object.values(e.fields ?? {}) : [];
    exportError.value = fields.length ? fields.join(" ") : describeApiError(e as Error);
  } finally {
    checking.value = false;
  }
}

/** Resumen corto de los datos de la entrada: lo que ayuda a entenderla, sin volcar el JSON. */
function detail(e: AuditEntryDto): string {
  const m = e.metadata as Record<string, unknown>;
  switch (e.action) {
    case "data.export":
      return t("auditLogPanel.kind_rows_rows", { kind: String(m.kind), rows: String(m.rows) });
    case "retention.update":
      return m.days === null ? t("auditLogPanel.back_to_the_organization_s_period") : t("auditLogPanel.days_days", { days: String(m.days) });
    case "retention.purge":
      return t("auditLogPanel.spans_spans_older_than_days_days", { spans: String(m.spans), days: String(m.days) });
    case "member.add":
      return `${m.role}${m.status === "pending" ? ` ${t("auditLogPanel.invited")}` : ""}`;
    case "apikey.create":
      return String(m.keyPrefix ?? "");
    case "alert.create":
    case "alert.update":
    case "alert.delete":
      return String(m.name ?? "");
    case "budget.update":
      return t("auditLogPanel.amount_month_warn_at_percent", { amount: String(m.monthlyUsd), percent: String(m.warnPercent) });
    case "model_match.update":
      return `${e.targetId ?? ""}: ${m.decision === "confirm" ? t("auditLogPanel.confirmed_name", { name: String(m.arenaName) }) : m.decision === "reject" ? t("auditLogPanel.rejected_the_candidates") : m.decision === "no_equivalent" ? t("auditLogPanel.not_listed_by_arena") : t("auditLogPanel.back_to_automatic")}`;
    case "audit.export":
      return t("auditLogPanel.records", { records: String(m.rows) });
    case "export.completed":
      return `${String(m.kind)}, ${t("auditLogPanel.records", { records: String(m.records) })}`;
    default:
      return e.targetId ? `${e.targetType ?? ""} ${e.targetId}`.trim() : "";
  }
}
</script>

<template>
  <div class="adm-card audit">
    <h3 class="adm-section-title">{{ t("auditLogPanel.download_title") }}</h3>
    <p class="adm-hint">{{ t("auditLogPanel.download_hint") }}</p>
    <div class="filters download-row">
      <FormField :label="t('auditLogPanel.from')">
        <input v-model="from" type="date" :aria-label="t('auditLogPanel.from')" />
      </FormField>
      <FormField :label="t('auditLogPanel.to_included')">
        <input v-model="to" type="date" :aria-label="t('auditLogPanel.to_included')" />
      </FormField>
      <Button variant="primary" :loading="checking" :disabled="!from || !to" @click="prepare">{{ t("auditLogPanel.prepare") }}</Button>
    </div>
    <p v-if="exportError" class="err" role="alert">{{ exportError }}</p>
    <div v-if="ready" class="ready">
      <span>{{ t("auditLogPanel.entries_ready", { count: String(ready.rows) }) }}</span>
      <a v-if="ready.rows > 0" class="download" :href="ready.url" download>{{ t("auditLogPanel.download") }}</a>
      <span v-else class="adm-hint">{{ t("auditLogPanel.nothing_in_that_range") }}</span>
    </div>
  </div>

  <div class="adm-card audit">
    <h3 class="adm-section-title">{{ t("auditLogPanel.audit_log") }}</h3>
    <p class="adm-hint">
      {{ t("auditLogPanel.who_opened_the_content_of_a") }}
    </p>

    <div class="filters">
      <FormField :label="t('auditLogPanel.what')">
        <select v-model="action" :aria-label="t('auditLogPanel.filter_by_action')">
          <option v-for="a in ACTIONS" :key="a.value" :value="a.value">{{ a.label }}</option>
        </select>
      </FormField>
      <FormField :label="t('auditLogPanel.experiment')">
        <select v-model="experimentId" :aria-label="t('auditLogPanel.filter_by_experiment')">
          <option value="">{{ t("auditLogPanel.all") }}</option>
          <option v-for="e in experiments" :key="e.id" :value="e.id">{{ e.name }}</option>
        </select>
      </FormField>
    </div>

    <EmptyState v-if="loaded && !items.length" variant="compact" icon="history">{{ t("auditLogPanel.nothing_recorded_for_this_filter_yet") }}</EmptyState>
    <DataTable v-else-if="items.length">
      <thead>
        <tr>
          <th>{{ t("auditLogPanel.when") }}</th>
          <th>{{ t("auditLogPanel.who") }}</th>
          <th>{{ t("auditLogPanel.what") }}</th>
          <th>{{ t("auditLogPanel.experiment") }}</th>
          <th>{{ t("auditLogPanel.detail") }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="e in items" :key="e.id">
          <td class="when">{{ formatDate(e.at) }}</td>
          <td>{{ e.actorLabel }}</td>
          <td>{{ LABEL[e.action] ?? e.action }}</td>
          <td>{{ e.experimentId ? (experimentName.get(e.experimentId) ?? t("auditLogPanel.deleted")) : "—" }}</td>
          <td class="detail">
            {{ detail(e) }}
            <a v-if="e.action === 'export.completed' && e.targetId" :href="api.exportManifestUrl(organization.id, e.targetId)" target="_blank" rel="noopener">{{ t("auditLogPanel.manifest") }}</a>
          </td>
        </tr>
      </tbody>
    </DataTable>
    <Button v-if="nextCursor" :disabled="loading" @click="load(true)">{{ t("auditLogPanel.show_older_entries") }}</Button>
  </div>
</template>

<style scoped>
.audit {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.filters {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}
select,
input {
  padding: 7px 9px;
  border: 1px solid var(--mt-border);
  border-radius: var(--mt-radius-sm);
  background: var(--mt-card);
  color: var(--mt-ink);
  font: inherit;
}
.download-row {
  align-items: flex-end;
}
.err {
  margin: 0;
  color: var(--mt-danger, #b42318);
  font-size: var(--mt-fs-md);
}
.ready {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: var(--mt-fs-md);
}
/* enlace de descarga real: Button no sirve archivos (igual que en ExperimentExport) */
.download {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  border-radius: var(--mt-radius-lg);
  background: var(--mt-accent);
  color: var(--mt-accent-ink);
  font-size: var(--mt-fs-md);
  font-weight: 600;
  text-decoration: none;
}
.when {
  white-space: nowrap;
  color: var(--mt-muted);
}
.detail {
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
</style>
