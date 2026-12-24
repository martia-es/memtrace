<script setup lang="ts">
import { computed } from "vue";
import type { ApprovalRequestDto, ApprovalRuleDto } from "@contract";
import { describeRule, profileLabel, requestTitle, STEP_MODE_LABEL, type StepMode } from "@/domain/approvals";
import PersonAvatar from "./assistants/PersonAvatar.vue";
import { t } from "../i18n";
import { lazyMessages } from "../../domain/translate";

/**
 * El recorrido de un cambio de prompt (ADR-076), de izquierda a derecha: publicar una versión y mover cada entorno. Cada
 * paso es una parada de una línea, con un avatar por cada quién tiene que aprobar: un perfil (cualquier persona que lo tenga) o una persona concreta que
 * aprueba siempre. Solo dibuja; quien lo usa pone el botón en el slot y decide qué paso está seleccionado.
 */
export interface FlowStep {
  action: "publish" | "promote";
  stage: string;
  label: string;
  /** la regla de este ámbito (en el prompt, la efectiva) */
  rule: ApprovalRuleDto | null;
  /** el suelo que pone la organización, si se muestra aparte */
  floor?: ApprovalRuleDto | null;
  /** en un agente, con regla de la organización en este paso: si la sigue, usa solo la suya o no pide aprobación */
  mode?: StepMode;
  /** el paso que se está editando */
  open?: boolean;
}

export interface FlowPerson { name: string; email: string; image: string | null }

/**
 * `people` pone la foto a cada persona obligatoria; `requests` son las solicitudes del prompt: la pendiente de un paso
 * marca en su tarjeta qué requisitos están cumplidos y cuáles faltan.
 */
const props = defineProps<{ steps: FlowStep[]; names: Record<string, string>; testPrefix: string; people?: Record<string, FlowPerson>; requests?: ApprovalRequestDto[] }>();

interface Need { key: string; kind: "role" | "person"; mark: string; label: string; tag: string; count: number; role?: string; userId?: string; done?: boolean }

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Los nodos de un paso: cuántas personas de cada perfil y las personas obligatorias, marcando lo que viene de la organización. */
function needsOf(step: FlowStep): Need[] {
  const out: Need[] = [];
  const seen = new Set<string>();
  for (const [rule, inherited] of [[step.floor ?? null, true], [step.rule, false]] as const) {
    for (const r of rule?.requirements ?? []) {
      const key = `role:${r.role}`;
      if (!inherited && seen.has(key)) continue;
      seen.add(key);
      out.push({ key: key + inherited, kind: "role", mark: profileLabel(r.role)[0]!, label: r.min > 1 ? t("approvalFlowChart.n_profile", { n: r.min, profile: profileLabel(r.role) }) : t("approvalFlowChart.any_profile", { profile: profileLabel(r.role) }), tag: inherited ? t("approvalFlowChart.from_the_organization") : "", count: r.min, role: r.role });
    }
    for (const id of rule?.approvers ?? []) {
      const key = `approver:${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const name = props.names[id] ?? t("approvalFlowChart.someone");
      out.push({ key, kind: "person", mark: initials(name), label: name, tag: inherited ? t("approvalFlowChart.required_by_the_organization") : t("approvalFlowChart.required"), count: 1, userId: id });
    }
  }
  return out;
}

/** La solicitud pendiente más reciente de este paso, si hay. */
function pendingOf(step: FlowStep): ApprovalRequestDto | null {
  const mine = (props.requests ?? []).filter((r) => r.status === "pending" && r.action === step.action && (step.action === "publish" || r.tag === step.stage));
  return mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

/** Marca cada requisito con lo que dice el servidor de la solicitud y devuelve cuántas aprobaciones faltan. */
function markProgress(needs: Need[], request: ApprovalRequestDto): number {
  const ev = request.evaluation;
  for (const n of needs) {
    if (n.role) {
      const r = ev.roles.find((x) => x.role === n.role);
      n.done = !r || r.have >= r.need;
    } else if (n.userId) n.done = !ev.missingApprovers.includes(n.userId);
  }
  for (const id of ev.missingApprovers) {
    if (needs.some((n) => n.userId === id)) continue;
    needs.push({ key: `approver:${id}`, kind: "person", mark: "?", label: props.names[id] ?? request.people[id] ?? t("approvalFlowChart.someone"), tag: t("approvalFlowChart.added_to_this_request"), count: 1, userId: id, done: false });
  }
  return ev.roles.reduce((sum, r) => sum + Math.max(0, r.need - r.have), 0) + ev.missingApprovers.length;
}

const cards = computed(() =>
  props.steps.map((step) => {
    const needs = needsOf(step);
    const pending = pendingOf(step);
    const missing = pending ? markProgress(needs, pending) : null;
    const env = step.action === "publish" ? "publish" : step.stage;
    const tone = ["publish", "dev", "pre", "pro"].includes(env) ? env : "other";
    const total = needs.reduce((sum, n) => sum + n.count, 0);
    return { step, needs, total, pending, missing, env, tone, id: `${step.action}-${step.stage || "publish"}` };
  }),
);
</script>

<template>
  <ol class="flow" role="group" :aria-label="t('approvalFlowChart.who_has_to_approve_each_step')">
    <li v-for="c in cards" :key="c.id" class="stop">
      <div class="card" :class="{ open: c.step.open, none: c.needs.length === 0 }" :data-testid="`${testPrefix}-${c.id}`">
        <span class="node" :class="`env-${c.tone}`" aria-hidden="true">{{ c.env === "publish" ? t("approvalFlowChart.publish") : c.env }}</span>
        <span class="title">{{ c.step.label }}</span>
        <p v-if="c.pending" class="pending" :class="{ clear: c.missing === 0 }" data-testid="step-missing">
          {{ t("approvalFlowChart.pending_request", { title: requestTitle(c.pending) }) }} ·
          {{ c.missing === 0 ? t("approvalFlowChart.nothing_missing") : t("approvalFlowChart.n_missing", { n: c.missing! }) }}
        </p>
        <ul class="needs">
          <li v-if="c.needs.length === 0" class="empty">{{ t("approvalFlowChart.no_approval") }}</li>
          <li v-for="n in c.needs" :key="n.key" class="need">
            <PersonAvatar v-if="n.userId && people?.[n.userId]" :name="people[n.userId]!.name" :email="people[n.userId]!.email" :image="people[n.userId]!.image" :size="48" />
            <span v-else class="mark" :class="n.kind" aria-hidden="true">{{ n.mark }}</span>
            <span class="label">
              {{ n.label }}
              <span v-if="n.tag" class="tag">{{ n.tag }}</span>
            </span>
            <span v-if="n.done !== undefined" class="state" :class="n.done ? 'ok' : 'miss'" :data-testid="n.done ? 'need-done' : 'need-missing'">{{ n.done ? t("approvalFlowChart.approved") : t("approvalFlowChart.missing") }}</span>
          </li>
        </ul>
        <!-- los datos de siempre, para quien los lea como texto -->
        <span class="sr" data-testid="rule-summary">{{ describeRule(c.step.rule, names) }}</span>
        <span v-if="c.step.floor" class="floor" data-testid="rule-floor">{{ t("approvalFlowChart.organization_rule", { rule: describeRule(c.step.floor, names) }) }}</span>
        <span v-if="c.step.mode" class="mode" :class="c.step.mode" data-testid="rule-mode">{{ STEP_MODE_LABEL[c.step.mode] }}</span>
        <div v-if="$slots.actions" class="actions"><slot name="actions" :step="c.step" /></div>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.flow { display: flex; align-items: stretch; margin: 0; padding: 0; list-style: none; overflow-x: auto; }
.stop { position: relative; display: flex; flex: 1 1 0; min-width: 140px; padding: 0 5px; }
/* la línea que une las paradas: media a cada lado del círculo */
.stop::before { content: ""; position: absolute; left: 0; right: 0; top: 34px; height: 4px; background: var(--mt-line); }
.stop:first-child::before { left: 50%; }
.stop:last-child::before { right: 50%; }
.card { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.node { width: 72px; height: 72px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 5px solid var(--mt-card); font: 800 var(--mt-fs-sm)/1 var(--mt-mono, monospace); background: var(--mt-soft); color: var(--mt-ink); overflow: hidden; }
.env-publish { background: var(--mt-accent-soft, var(--mt-soft)); }
.env-pre { background: var(--mt-warn-bg, var(--mt-soft)); color: var(--mt-warn-ink, var(--mt-ink)); }
.env-pro { background: var(--mt-accent, var(--mt-ink)); color: var(--mt-accent-ink, #fff); }
.title { font-size: var(--mt-fs-read); font-weight: 800; color: var(--mt-ink); }
.needs { align-self: stretch; flex: 1; display: flex; flex-wrap: wrap; justify-content: center; align-content: flex-start; gap: 12px 6px; margin: 0; padding: 16px 6px; list-style: none; border-radius: 12px; background: var(--mt-soft); }
.card.open .needs { background: var(--mt-accent-soft, var(--mt-soft)); }
.empty { align-self: center; font-size: var(--mt-fs-md); color: var(--mt-muted); }
.need { width: 84px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.mark { width: 48px; height: 48px; display: inline-flex; align-items: center; justify-content: center; font-size: var(--mt-fs-lg); font-weight: 800; border-radius: 14px; background: var(--mt-accent-soft, var(--mt-line)); color: var(--mt-ink); }
.mark.person { border-radius: 50%; background: var(--mt-warn-bg, var(--mt-line)); }
.label { display: flex; flex-direction: column; gap: 1px; font-size: var(--mt-fs-sm); line-height: 1.3; font-weight: 700; color: var(--mt-ink); overflow-wrap: anywhere; }
.tag { font-weight: 600; color: var(--mt-muted); }
.pending { margin: 0; font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-warn-ink, var(--mt-ink)); }
.pending.clear { color: var(--mt-ok-ink, var(--mt-ink)); }
.state { font-size: var(--mt-fs-sm); font-weight: 800; }
.state.ok { color: var(--mt-ok-ink, var(--mt-ink)); }
.state.miss { color: var(--mt-warn-ink, var(--mt-ink)); }
.floor { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.mode { padding: 2px 8px; border-radius: 10px; font-size: var(--mt-fs-sm); font-weight: 800; background: var(--mt-soft); color: var(--mt-ink); }
.mode.none { background: var(--mt-ok-bg, var(--mt-line)); color: var(--mt-ok-ink, var(--mt-ink)); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.actions { display: flex; justify-content: center; gap: 8px; }

@media (max-width: 899px) {
  .flow { flex-direction: column; gap: 24px; overflow-x: visible; }
  .stop { flex: none; min-width: 0; padding: 0; }
  .stop::before { display: none; }
}
</style>
