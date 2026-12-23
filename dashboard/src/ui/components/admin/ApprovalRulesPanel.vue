<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useQuasar } from "quasar";
import type { ApprovalRulesResponse } from "@contract";
import type { ApprovalScope } from "@/application/prompt-api";
import { describeApiError } from "@/application/describe-api-error";
import { belowFloor, describeRule, profileLabel, ruleFor, sameRule, stepLabel, stepMode, steps, type StepMode } from "@/domain/approvals";
import { usePromptApi } from "../../composables/usePromptApi";
import ApprovalFlowChart, { type FlowStep } from "../ApprovalFlowChart.vue";
import Button from "../Button.vue";
import Checkbox from "../Checkbox.vue";
import LoadingState from "../LoadingState.vue";
import Radio from "../Radio.vue";
import { t, tp } from "../../i18n";
import { lazyMessages } from "../../../domain/translate";

/**
 * Reglas de aprobación de prompts (ADR-076), de la organización o de un experimento: por cada paso (publicar una versión y
 * mover cada entorno) cuántas personas de qué perfil tienen que aprobar y quién tiene que aprobar sí o sí. Un experimento
 * parte del suelo de la organización y solo puede endurecerlo; la API lo exige, aquí además se avisa antes de guardar. La única
 * salida es una excepción por paso que concede un `org_admin` (la pestaña solo la ve quien tiene `approval:manage`) y queda en la
 * auditoría. En un paso con regla de la organización la excepción y la regla propia se presentan como UNA elección de tres
 * (seguir la de la organización, usar solo la propia, no pedir aprobación) y un solo Save aplica lo que haga falta.
 */
const props = defineProps<{ scope: ApprovalScope }>();

const api = usePromptApi();
const $q = useQuasar();

const data = ref<ApprovalRulesResponse | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);
const saving = ref(false);

async function load() {
  loading.value = true;
  loadError.value = null;
  try {
    data.value = await api.getApprovalRules(props.scope);
  } catch (error) {
    loadError.value = describeApiError(error as Error);
  } finally {
    loading.value = false;
  }
}
void load();

const isExperiment = computed(() => props.scope.type === "experiment");
const rows = computed(() => steps(data.value?.options.environments ?? []));
const names = computed(() => Object.fromEntries((data.value?.options.candidates ?? []).map((c) => [c.userId, c.name?.trim() || c.email])));
const orgRuleOf = (action: "publish" | "promote", stage: string) => ruleFor(data.value?.organizationRules ?? [], action, stage);
const ownRuleOf = (action: "publish" | "promote", stage: string) => ruleFor(data.value?.rules ?? [], action, stage);
const isExempt = (action: "publish" | "promote", stage: string) => (data.value?.exemptions ?? []).some((x) => x.action === action && x.stage === stage);
/** El suelo que de verdad aplica a este agente: el de la organización, salvo que lo hayan eximido en ese paso. */
const floorOf = (action: "publish" | "promote", stage: string) => (isExempt(action, stage) ? null : orgRuleOf(action, stage));
const allowedRoles = (action: "publish" | "promote") => (action === "publish" ? data.value?.options.publishRoles : data.value?.options.roles) ?? [];

/** El modo de un agente en un paso con regla de la organización; null si no hay tal regla (o es la organización). */
const modeOf = (action: "publish" | "promote", stage: string): StepMode | null =>
  isExperiment.value && orgRuleOf(action, stage) ? stepMode({ exempt: isExempt(action, stage), hasOwnRule: !!ownRuleOf(action, stage) }) : null;

// ---- organigrama: quién aprueba en cada paso ----
const flowSteps = computed<FlowStep[]>(() =>
  rows.value.map((row) => ({
    ...row,
    rule: ruleFor(data.value?.rules ?? [], row.action, row.stage),
    floor: isExperiment.value ? floorOf(row.action, row.stage) : null,
    mode: modeOf(row.action, row.stage) ?? undefined,
    open: editing.value?.action === row.action && editing.value.stage === row.stage,
  })),
);

// ---- editor de un paso ----
const isEditing = (row: { action: string; stage: string }) => editing.value?.action === row.action && editing.value.stage === row.stage;
const editing = ref<{ action: "publish" | "promote"; stage: string } | null>(null);
const draft = reactive<{ mins: Record<string, number>; approvers: string[] }>({ mins: {}, approvers: [] });

const mode = ref<StepMode | null>(null);

/** Rellena el borrador según el modo: seguir (suelo + lo propio), solo lo propio, o nada. */
function fill(row: { action: "publish" | "promote"; stage: string }, as: StepMode | null) {
  const current = ownRuleOf(row.action, row.stage);
  const floor = as === "own" || as === "none" ? null : orgRuleOf(row.action, row.stage);
  draft.mins = {};
  for (const role of allowedRoles(row.action)) draft.mins[role] = 0;
  if (as !== "none") for (const source of [floor, current]) for (const r of source?.requirements ?? []) draft.mins[r.role] = Math.max(draft.mins[r.role] ?? 0, r.min);
  if (as === null && !current && !floor) draft.mins[allowedRoles(row.action)[0] ?? ""] = 1;
  draft.approvers = as === "none" ? [] : [...new Set([...(floor?.approvers ?? []), ...(current?.approvers ?? [])])];
}

function edit(row: { action: "publish" | "promote"; stage: string }) {
  mode.value = modeOf(row.action, row.stage);
  fill(row, mode.value);
  editing.value = { action: row.action, stage: row.stage };
}

function setMode(next: unknown) {
  if (!editing.value || (next !== "follow" && next !== "own" && next !== "none")) return;
  mode.value = next;
  fill(editing.value, next);
}

/** Cuántas aprobaciones pide un paso (perfiles y personas, sin repetir lo que la organización ya pide). */
const approvalsOf = (row: { action: "publish" | "promote"; stage: string }) => {
  const sources = [isExperiment.value ? floorOf(row.action, row.stage) : null, ownRuleOf(row.action, row.stage)];
  const roles = new Set(sources.flatMap((r) => r?.requirements.map((x) => x.role) ?? []));
  const people = new Set(sources.flatMap((r) => r?.approvers ?? []));
  return roles.size + people.size;
};
/** La frase de arriba: lo que cuesta llegar al último entorno. */
const summary = computed(() => {
  const last = [...rows.value].reverse().find((r) => r.action === "promote");
  const n = last ? approvalsOf(last) : 0;
  return last && n > 0 ? tp("approvalRulesPanel.reach_stage", n, { stage: last.stage }) : t("approvalRulesPanel.no_step_needs_approval");
});

const candidate = computed(() => ({
  requirements: Object.entries(draft.mins).filter(([, min]) => min > 0).map(([role, min]) => ({ role, min })),
  approvers: draft.approvers,
}));
/** La regla que se está escribiendo, dicha en una frase. */
const preview = computed(() => {
  if (!editing.value) return "";
  const what = editing.value.action === "publish" ? t("approvalRulesPanel.publish_a_version") : t("approvalRulesPanel.move_stage", { stage: editing.value.stage });
  const parts = [
    ...candidate.value.requirements.map((r) => tp("approvalRulesPanel.people", r.min, { profile: profileLabel(r.role).toLowerCase() })),
    ...candidate.value.approvers.map((id) => names.value[id] ?? t("approvalRulesPanel.someone")),
  ];
  const total = candidate.value.requirements.reduce((n, r) => n + r.min, 0) + candidate.value.approvers.length;
  if (parts.length === 0) return t("approvalRulesPanel.nobody_has_to_approve_anyone_who", { what });
  return tp("approvalRulesPanel.needed", total, { what, total, parts: parts.join(", ") });
});
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Solo al seguir la regla de la organización hay un suelo que no se puede bajar; usando la propia o sin aprobación ya no aplica. */
const floorProblem = computed(() => (editing.value && isExperiment.value && mode.value !== "own" && mode.value !== "none" ? belowFloor(candidate.value, orgRuleOf(editing.value.action, editing.value.stage)) : null));
const isEmpty = computed(() => candidate.value.requirements.length === 0 && candidate.value.approvers.length === 0);
/** Una regla sin perfiles ni personas no se guarda: se explica por qué y cómo quitar la que haya. */
const emptyHint = computed(() => {
  if (!editing.value || !isEmpty.value || mode.value === "none") return null;
  if (mode.value) return t("approvalRulesPanel.choose_at_least_one_profile_or");
  if (ownRuleOf(editing.value.action, editing.value.stage)) return t("approvalRulesPanel.a_rule_needs_at_least_one");
  return t("approvalRulesPanel.a_rule_needs_at_least_one2");
});
const canSave = computed(() => !saving.value && !floorProblem.value && (mode.value === "none" || !isEmpty.value));

function setMin(role: string, value: string) {
  const n = Math.trunc(Number(value));
  draft.mins[role] = Number.isFinite(n) ? Math.min(10, Math.max(0, n)) : 0;
}
function toggleRole(role: string, on: boolean) {
  draft.mins[role] = on ? Math.max(1, draft.mins[role] ?? 0) : 0;
}
function toggleApprover(userId: string, on: boolean) {
  draft.approvers = on ? [...draft.approvers, userId] : draft.approvers.filter((id) => id !== userId);
}

const MODE_SAVED: Record<StepMode, string> = lazyMessages({
  follow: "approvalRulesPanel.this_agent_follows_the_organization_s",
  own: "approvalRulesPanel.this_agent_uses_its_own_rule",
  none: "approvalRulesPanel.this_step_needs_no_approval_for",
});

/**
 * Aplica lo que haga falta para el modo elegido, en el orden que la API exige: la exención va ANTES de la regla propia (si no, la
 * API la compararía con el suelo) y se quita ANTES de volver a seguir la regla de la organización.
 */
async function applyMode(chosen: StepMode, step: { action: "publish" | "promote"; stage: string }) {
  if (props.scope.type !== "experiment") return;
  const { id } = props.scope;
  const own = ownRuleOf(step.action, step.stage);
  const exempt = isExempt(step.action, step.stage);
  if (chosen === "follow") {
    if (exempt) await api.setApprovalExemption(id, step.action, step.stage, false);
    const floor = orgRuleOf(step.action, step.stage);
    if (floor && sameRule(candidate.value, floor)) {
      if (own) await api.deleteApprovalRule(props.scope, step.action, step.stage);
    } else await api.setApprovalRule(props.scope, { ...step, ...candidate.value });
    return;
  }
  if (!exempt) await api.setApprovalExemption(id, step.action, step.stage, true);
  if (chosen === "own") await api.setApprovalRule(props.scope, { ...step, ...candidate.value });
  else if (own) await api.deleteApprovalRule(props.scope, step.action, step.stage);
}

async function save() {
  if (!editing.value) return;
  saving.value = true;
  try {
    if (mode.value) await applyMode(mode.value, editing.value);
    else await api.setApprovalRule(props.scope, { ...editing.value, ...candidate.value });
    const saved = mode.value;
    editing.value = null;
    await load();
    $q.notify({ message: saved ? MODE_SAVED[saved] : t("approvalRulesPanel.approval_rule_saved"), color: "positive", timeout: 3000 });
  } catch (error) {
    $q.notify({ message: t("approvalRulesPanel.could_not_save_the_rule_error", { error: describeApiError(error as Error) }), color: "negative", timeout: 5000 });
  } finally {
    saving.value = false;
  }
}

async function remove(row: { action: "publish" | "promote"; stage: string }) {
  saving.value = true;
  try {
    await api.deleteApprovalRule(props.scope, row.action, row.stage);
    if (editing.value?.action === row.action && editing.value.stage === row.stage) editing.value = null;
    await load();
    $q.notify({ message: t("approvalRulesPanel.rule_removed_no_approval_needed_here"), color: "positive", timeout: 3000 });
  } catch (error) {
    $q.notify({ message: t("approvalRulesPanel.could_not_remove_the_rule_error", { error: describeApiError(error as Error) }), color: "negative", timeout: 5000 });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="rules" data-testid="approval-rules">
    <LoadingState v-if="loading && !data" fill data-testid="rules-loading" />
    <p v-else-if="loadError" class="adm-empty" role="alert" data-testid="rules-error">{{ loadError }}</p>
    <template v-else-if="data">
      <div class="summary">
        <p class="headline" data-testid="rules-summary">{{ summary }}</p>
        <details class="help">
          <summary :aria-label="t('approvalRulesPanel.how_it_works')">?</summary>
          <div class="help-body">
            <p>
              <template v-if="isExperiment">{{ t("approvalRulesPanel.a_change_travels_left_to_right") + " " }}<b>{{ t("approvalRulesPanel.stricter") }}</b>{{ t("approvalRulesPanel.ask_for_more_people_or_add") }}</template>
              <template v-else>{{ t("approvalRulesPanel.a_change_travels_left_to_right2") }}</template>
            </p>
            <p class="legend">
              <span><i class="mark role">T</i>{{ t("approvalRulesPanel.any_person_with_the_profile") }}</span>
              <span><i class="mark person">MF</i>{{ t("approvalRulesPanel.this_person_always") }}</span>
            </p>
          </div>
        </details>
      </div>
      <ApprovalFlowChart :steps="flowSteps" :names="names" test-prefix="rule">
        <template #actions="{ step }">
          <Button size="sm" :class="isEditing(step) ? 'primary' : 'ghost'" :disabled="saving" data-testid="rule-edit" @click="edit(step)">
            {{ isEditing(step) ? t("approvalRulesPanel.editing") : ruleFor(data.rules, step.action, step.stage) ? t("approvalRulesPanel.edit_rule") : t("approvalRulesPanel.set_up") }}
          </Button>
        </template>
      </ApprovalFlowChart>

      <div v-if="editing" class="scrim" @click="editing = null" />
      <aside v-if="editing" class="editor" data-testid="rule-editor" role="dialog" :aria-label="t('approvalRulesPanel.edit_the_rule')" @keydown.esc="editing = null">
        <form @submit.prevent="save">
          <header>
            <span class="env">{{ editing.action === "publish" ? t("approvalRulesPanel.publish") : editing.stage }}</span>
            <h4>{{ t("approvalRulesPanel.rule_for_step", { step: stepLabel(editing.action, editing.stage).toLowerCase() }) }}</h4>
            <Button variant="danger" size="sm" v-if="!mode && ruleFor(data.rules, editing.action, editing.stage)" class="remove" :disabled="saving" data-testid="rule-remove" @click="remove(editing)">{{ t("approvalRulesPanel.remove_rule") }}</Button>
            <Button variant="icon" type="button" class="close" :aria-label="t('approvalRulesPanel.cancel')" @click="editing = null">✕</Button>
          </header>
          <div v-if="mode" class="modes" role="radiogroup" :aria-label="t('approvalRulesPanel.what_this_agent_does_in_this')" data-testid="rule-modes">
            <span class="kicker">{{ t("approvalRulesPanel.in_this_step_this_agent") }}</span>
            <Radio class="opt" :class="{ on: mode === 'follow' }" name="step-mode" value="follow" :model-value="mode" data-testid="mode-follow" @update:model-value="setMode">
              <span class="txt"><b>{{ t('approvalRulesPanel.follow_the_organization_s_rule') }}</b><span class="adm-hint">{{ t('approvalRulesPanel.rule_you_can_still_add_more', { rule: describeRule(orgRuleOf(editing.action, editing.stage), names) }) }}</span></span>
            </Radio>
            <Radio class="opt" :class="{ on: mode === 'own' }" name="step-mode" value="own" :model-value="mode" data-testid="mode-own" @update:model-value="setMode">
              <span class="txt"><b>{{ t("approvalRulesPanel.use_its_own_rule_instead") }}</b><span class="adm-hint">{{ t("approvalRulesPanel.replaces_the_organization_s_rule_in") }}</span></span>
            </Radio>
            <Radio class="opt" :class="{ on: mode === 'none' }" name="step-mode" value="none" :model-value="mode" data-testid="mode-none" @update:model-value="setMode">
              <span class="txt"><b>{{ t("approvalRulesPanel.no_approval") }}</b><span class="adm-hint">{{ t("approvalRulesPanel.whoever_can_do_this_does_it") }}</span></span>
            </Radio>
          </div>
          <div class="cols" :class="{ single: mode === 'none' }">
            <fieldset v-if="mode !== 'none'">
              <legend>{{ t("approvalRulesPanel.profiles") }}</legend>
              <p v-if="editing.action === 'publish'" class="adm-hint">{{ t("approvalRulesPanel.publishing_a_version_is_a_review") }}</p>
              <label v-for="role in allowedRoles(editing.action)" :key="role" class="row" :class="{ on: (draft.mins[role] ?? 0) > 0 }">
                <Checkbox :checked="(draft.mins[role] ?? 0) > 0" :data-testid="`role-${role}`" @change="toggleRole(role, ($event.target as HTMLInputElement).checked)" />
                <span class="grow">{{ profileLabel(role) }}</span>
                <input
                  type="number"
                  min="1"
                  max="10"
                  class="min"
                  :disabled="(draft.mins[role] ?? 0) === 0"
                  :value="draft.mins[role] || ''"
                  :aria-label="t('approvalRulesPanel.approvals_needed_from_profile', { profile: profileLabel(role) })"
                  :data-testid="`min-${role}`"
                  @input="setMin(role, ($event.target as HTMLInputElement).value)"
                />
              </label>
              <p class="adm-hint">{{ t("approvalRulesPanel.a_person_counts_for_the_profile") }}</p>
            </fieldset>
            <fieldset v-if="mode !== 'none'">
              <legend>{{ t("approvalRulesPanel.people_who_must_always_approve") + " " }}<span>{{ t("approvalRulesPanel.optional") }}</span></legend>
              <p v-if="data.options.candidates.length === 0" class="adm-hint">{{ t("approvalRulesPanel.nobody_can_approve_yet_add_members") }}</p>
              <Checkbox v-for="c in data.options.candidates" :key="c.userId" class="row" :class="{ on: draft.approvers.includes(c.userId) }" :checked="draft.approvers.includes(c.userId)" :data-testid="`approver-${c.userId}`" @change="toggleApprover(c.userId, ($event.target as HTMLInputElement).checked)"> <span class="mark person">{{ initials(c.name?.trim() || c.email) }}</span>
                <span class="grow">{{ c.name?.trim() || c.email }}</span>
                <span class="adm-hint">{{ c.roles.map(profileLabel).join(", ") }}</span></Checkbox>
            </fieldset>
            <div class="means">
              <span class="kicker">{{ t("approvalRulesPanel.what_this_means") }}</span>
              <p data-testid="rule-preview">{{ preview }}</p>
              <p class="small">{{ t("approvalRulesPanel.the_person_who_asks_never_counts") }}</p>
              <p v-if="emptyHint" class="hint" role="note" data-testid="rule-empty-hint">{{ emptyHint }}</p>
              <p v-if="floorProblem" class="problem" role="alert" data-testid="rule-floor-problem">{{ floorProblem }}</p>
              <div class="actions">
                <Button size="sm" @click="editing = null">{{ t("approvalRulesPanel.cancel") }}</Button>
                <Button variant="primary" size="sm" type="submit" :disabled="!canSave" data-testid="rule-save">{{ saving ? t("approvalRulesPanel.saving") : t("approvalRulesPanel.save_rule") }}</Button>
              </div>
            </div>
          </div>
        </form>
      </aside>
    </template>
  </div>
</template>

<style scoped>
.rules { display: flex; flex-direction: column; gap: 14px; }
.summary { display: flex; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
.headline { margin: 0; font-size: var(--mt-fs-read); font-weight: 600; line-height: 1.4; color: var(--mt-ink); }
.help summary { width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--mt-soft); color: var(--mt-muted); font-size: var(--mt-fs-sm); font-weight: 800; cursor: pointer; list-style: none; }
.help summary::-webkit-details-marker { display: none; }
.help-body { margin-top: 10px; max-width: 640px; padding: 12px 14px; border-radius: 10px; background: var(--mt-soft); font-size: var(--mt-fs-md); line-height: 1.55; color: var(--mt-muted); }
.help-body p { margin: 0 0 8px; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; font-size: var(--mt-fs-sm); font-weight: 600; color: var(--mt-muted); }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.mark { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; flex: none; border-radius: 4px; font-size: var(--mt-fs-sm); font-weight: 800; font-style: normal; background: var(--mt-accent-soft, var(--mt-line)); color: var(--mt-ink); }
.mark.person { border-radius: 50%; font-size: var(--mt-fs-sm); background: var(--mt-warn-bg, var(--mt-line)); }

.scrim { position: fixed; inset: 0; z-index: 999; background: rgba(10, 35, 33, 0.28); }
.editor { position: fixed; top: 0; right: 0; bottom: 0; z-index: 1000; width: min(480px, 100vw); display: flex; flex-direction: column; background: var(--mt-card); box-shadow: -12px 0 32px rgba(10, 35, 33, 0.16); }
.editor form { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; }
header { display: flex; align-items: center; gap: 10px; padding: 24px 28px 8px; }
header h4 { flex: 1; margin: 0; font-size: var(--mt-fs-lg); font-weight: 800; }
.close { flex: none; }
.env { height: 22px; padding: 0 8px; display: inline-flex; align-items: center; border-radius: 4px; font: 800 var(--mt-fs-sm)/1 var(--mt-mono, monospace); background: var(--mt-accent, var(--mt-ink)); color: var(--mt-accent-ink, #fff); }
.modes { display: flex; gap: 4px; margin: 12px 28px 4px; padding: 4px; border-radius: 10px; background: var(--mt-soft); }
.modes .kicker { display: none; }
.opt { position: relative; flex: 1; justify-content: center; padding: 8px 6px; border-radius: 8px; cursor: pointer; text-align: center; }
.opt :deep(.dot) { position: absolute; opacity: 0; pointer-events: none; }
.opt.on { background: var(--mt-card); }
.opt .txt { display: flex; flex-direction: column; font-size: var(--mt-fs-md); }
.opt .adm-hint { display: none; }
.cols, .cols.single { display: flex; flex-direction: column; gap: 22px; padding: 16px 28px; }
fieldset { border: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
legend { padding: 0; font-size: var(--mt-fs-md); font-weight: 800; float: left; margin-bottom: 8px; width: 100%; }
legend span { font-weight: 500; color: var(--mt-muted); }
legend + * { clear: both; }
.row { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 14px; box-sizing: border-box; border-radius: 10px; background: var(--mt-soft); font-size: var(--mt-fs-md); font-weight: 700; cursor: pointer; }
.row.on { background: var(--mt-accent-soft, var(--mt-soft)); }
.grow { flex: 1; min-width: 0; }
.min { width: 56px; height: 28px; padding: 0 6px; border: none; border-radius: var(--mt-radius-xs); background: var(--mt-card); color: var(--mt-ink); font: inherit; font-family: var(--mt-mono, monospace); font-weight: 800; text-align: center; }
.means { display: flex; flex-direction: column; gap: 6px; padding: 16px 18px; border-radius: 10px; background: var(--mt-accent-soft, var(--mt-soft)); }
.means p { margin: 0; font-size: var(--mt-fs-read); line-height: 1.5; font-weight: 700; color: var(--mt-ink); }
.means p.small { font-size: var(--mt-fs-sm); font-weight: 500; color: var(--mt-muted); }
.kicker { font-size: var(--mt-fs-sm); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--mt-muted); }
.means p.hint { padding: 8px 10px; font-size: var(--mt-fs-md); font-weight: 500; color: var(--mt-muted); background: var(--mt-card); border-radius: var(--mt-radius-sm); }
.problem { padding: 8px 10px; font-size: var(--mt-fs-md) !important; color: var(--mt-err-ink) !important; background: var(--mt-err-bg); border-radius: var(--mt-radius-sm); }
.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
</style>
