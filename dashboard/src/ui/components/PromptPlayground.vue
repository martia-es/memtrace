<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { PromptPlaygroundResponse, PromptUsageDto, PromptVersionDto } from "@contract";
import { describeApiError } from "@/application/describe-api-error";
import { agentReadsPrompt, playgroundChoices, playgroundTargets, replayInputOf } from "@/domain/prompt-playground";
import { formatDuration } from "@/domain/format";
import { useAssistantApi } from "../composables/useAssistantApi";
import { useAsync } from "../composables/useAsync";
import { usePromptApi } from "../composables/usePromptApi";
import { useTraceApi } from "../composables/useTraceApi";
import ErrorBanner from "./ErrorBanner.vue";
import Select from "./Select.vue";
import TextInput from "./TextInput.vue";
import Button from "./Button.vue";
import Pill from "./Pill.vue";
import SegmentedControl from "./SegmentedControl.vue";
import { t } from "../i18n";

/**
 * Probar versiones de un prompt en el asistente real (ADR-071): se ejecuta el agente de verdad, con sus tools y su RAG, sin
 * mover ningún tag. Hasta dos versiones a la vez, una al lado de la otra; el mensaje puede venir de una traza real.
 */
const props = defineProps<{ experimentId: string; promptId: string; versions: PromptVersionDto[]; selected: number | null; usage: PromptUsageDto[]; initialTrace: string | null; initialFirst?: number | null; initialSecond?: number | null }>();

const assistants = useAssistantApi();
const traces = useTraceApi();
const api = usePromptApi();

const card = useAsync((signal) => assistants.getAssistant(props.experimentId, signal));
onMounted(() => void card.run());
const targets = computed(() => (card.data.value ? playgroundTargets(card.data.value) : null));
const choices = computed(() => (card.data.value ? playgroundChoices(card.data.value) : []));
const environmentOptions = computed(() => choices.value.map((c) => ({
  value: c.deployment.id,
  label: c.disabledReason ? t("promptPlayground.env_not_available", { env: c.label }) : c.label,
  disabled: c.disabledReason !== null,
  testid: `playground-env-${c.deployment.environment.key}`,
})));
const blocked = computed(() => choices.value.filter((c) => c.disabledReason !== null));
const selected = computed(() => targets.value?.usable.find((t) => t.deployment.id === deploymentId.value) ?? null);
const environmentName = computed(() => selected.value?.deployment.environment.label ?? "");
const showSetup = ref(false);
const deploymentId = ref<string | null>(null);
watch(targets, (t) => {
  if (deploymentId.value === null && t?.usable[0]) deploymentId.value = t.usable[0].deployment.id;
}, { immediate: true });
const environmentKey = computed(() => selected.value?.deployment.environment.key ?? null);
const reads = computed(() => (environmentKey.value ? agentReadsPrompt(props.usage, environmentKey.value) : true));

// ---- qué versiones
const versionOptions = computed(() => props.versions.map((v) => ({ label: `v${v.version}${v.message ? ` · ${v.message}` : ""}`, value: v.version })));
const first = ref<number | null>(props.initialFirst ?? props.selected);
const second = ref<number | null>(props.initialSecond ?? null);
watch(() => props.selected, (v) => { if (first.value === null) first.value = v; });
const secondOptions = computed(() => versionOptions.value.filter((o) => o.value !== first.value));

// ---- qué mensaje
const message = ref("");
const traceId = ref(props.initialTrace ?? "");
const original = ref<{ traceId: string; answer: string | null } | null>(null);
// mensajes anteriores de la persona: el agente los recibe de nuevo, en la misma sesión, antes del mensaje que se prueba (ADR-075)
const history = ref<string[]>([]);
const MAX_HISTORY = 10;
function removeEarlier(index: number) { history.value = history.value.filter((_, i) => i !== index); }
const loadingTrace = ref(false);
const traceProblem = ref<string | null>(null);
async function loadTrace() {
  const id = traceId.value.trim();
  if (id === "") return;
  loadingTrace.value = true;
  traceProblem.value = null;
  try {
    const detail = await traces.getTrace(id);
    const found = replayInputOf(detail.roots);
    if (found.message === null) {
      traceProblem.value = t("promptPlayground.that_trace_has_no_captured_message");
      original.value = null;
      return;
    }
    message.value = found.message;
    original.value = { traceId: id, answer: found.answer };
    history.value = await earlierMessages(detail.conversationId, id);
  } catch (error) {
    traceProblem.value = describeApiError(error as Error);
  } finally {
    loadingTrace.value = false;
  }
}
/** Los mensajes de la persona en los turnos anteriores de la misma conversación; vacío si no hay conversación o no se captura contenido. */
async function earlierMessages(conversationId: string | null, traceId: string): Promise<string[]> {
  if (!conversationId) return [];
  try {
    const turns = (await traces.getTranscript(conversationId)).turns;
    const at = turns.findIndex((t) => t.traceId === traceId);
    if (at <= 0) return [];
    return turns.slice(0, at).map((t) => t.user?.trim() ?? "").filter((m) => m !== "").slice(-MAX_HISTORY);
  } catch {
    return [];
  }
}
onMounted(() => { if (props.initialTrace) void loadTrace(); });

// ---- ejecutar
interface Outcome { version: number; result: PromptPlaygroundResponse | null; error: string | null }
const outcomes = ref<Outcome[]>([]);
const running = ref(false);
const canRun = computed(() => !running.value && deploymentId.value !== null && first.value !== null && message.value.trim() !== "");

async function run() {
  const versions = [first.value, second.value].filter((v): v is number => v !== null);
  const earlier = history.value.map((m) => m.trim()).filter((m) => m !== "");
  running.value = true;
  outcomes.value = [];
  try {
    // las dos versiones a la vez: cada una lleva su propio token, no se pisan
    outcomes.value = await Promise.all(
      versions.map(async (version): Promise<Outcome> => {
        try {
          return { version, result: await api.runPlayground(props.experimentId, props.promptId, { deploymentId: deploymentId.value!, version, message: message.value, ...(earlier.length > 0 ? { history: earlier } : {}) }), error: null };
        } catch (error) {
          return { version, result: null, error: describeApiError(error as Error) };
        }
      }),
    );
  } finally {
    running.value = false;
  }
}
</script>

<template>
  <div class="playground" data-testid="playground">
    <ErrorBanner v-if="card.error.value" :error="card.error.value" @retry="card.run()" />
    <p v-else-if="card.loading.value && !card.data.value" class="muted">{{ t("promptPlayground.loading_the_agent") }}</p>
    <p v-else-if="targets?.unavailable" class="warn" data-testid="playground-unavailable">{{ targets.unavailable }}</p>

    <template v-else-if="targets">
      <p class="intro">{{ t("promptPlayground.try_how_your_agent_answers") }} <b>{{ t("promptPlayground.nothing_changes_for_your_users") }}</b></p>

      <b class="step">{{ t("promptPlayground.step_where") }}</b>
      <div class="pick">
        <SegmentedControl v-model="deploymentId" :options="environmentOptions" :aria-label="t('promptPlayground.step_where')" data-testid="playground-deployment" />
        <span v-if="selected" class="faint mono small" data-testid="playground-deployment-label">{{ selected.deployment.apiUrl }}</span>
      </div>
      <p v-for="c in blocked" :key="c.deployment.id" class="faint small" data-testid="playground-blocked">{{ c.label }}: {{ c.disabledReason }}</p>

      <div v-if="!reads" class="notice" data-testid="playground-not-reading">
        <p class="warn small">
          {{ t("promptPlayground.your_agent_is_not_set_up", { env: environmentName }) }}
          <Button variant="link" :aria-expanded="showSetup" data-testid="playground-setup" @click="showSetup = !showSetup">{{ t("promptPlayground.how_to_set_it_up") }}</Button>
        </p>
        <p v-if="showSetup" class="small" data-testid="playground-setup-steps">
          {{ t("promptPlayground.setup_read_with") }} <code>memtrace.prompts</code>{{ t("promptPlayground.setup_run_with") + " " }}<code>MEMTRACE_ALLOW_PROMPT_OVERRIDE=true</code>{{ " " + t("promptPlayground.and_the") + " " }}<code>PromptOverrideMiddleware</code>.
        </p>
      </div>

      <b class="step">{{ t("promptPlayground.step_compare") }}</b>
      <div class="pick">
        <span>{{ t("promptPlayground.version_to_test") }}</span>
        <Select v-model="first" :options="versionOptions" data-testid="playground-first" />
        <span>{{ t("promptPlayground.compare_with") }}</span>
        <Select v-model="second" :options="secondOptions" :placeholder="t('promptPlayground.none')" data-testid="playground-second" />
        <Button size="sm" v-if="second !== null" data-testid="playground-clear" @click="second = null">{{ t("promptPlayground.clear") }}</Button>
      </div>

      <b class="step">{{ t("promptPlayground.step_message") }}</b>
      <section class="panel">
        <header>
          <b>{{ t("promptPlayground.message") }}</b>
          <span v-if="original" class="tag mono">{{ t("promptPlayground.from_id", { id: original.traceId }) }}</span>
          <span v-else class="faint small">{{ t("promptPlayground.what_does_the_person_say") }}</span>
        </header>
        <div class="earlier" data-testid="playground-history">
          <div v-for="(_, i) in history" :key="i" class="turn">
            <span class="who mono">{{ t("promptPlayground.person") }}</span>
            <TextInput v-model="history[i]" size="sm" :data-testid="`playground-earlier-${i}`" />
            <Button variant="icon" size="sm" class="x" :aria-label="t('promptPlayground.remove_earlier_message_n', { n: i + 1 })" :data-testid="`playground-earlier-remove-${i}`" @click="removeEarlier(i)">×</Button>
          </div>
          <p class="faint small note">
            <template v-if="history.length > 0">{{ t("promptPlayground.the_agent_receives_these_first_in") }}</template>
            <template v-else>{{ t("promptPlayground.no_earlier_messages") }}</template>
            <Button variant="link" v-if="history.length < MAX_HISTORY" class="add" data-testid="playground-add-earlier" @click="history.push('')">{{ t("promptPlayground.add_an_earlier_message") }}</Button>
          </p>
        </div>
        <div class="body">
          <TextInput v-model="message" multiline :rows="3" :placeholder="t('promptPlayground.what_does_the_person_say')" data-testid="playground-message" />
          <p v-if="traceProblem" class="warn small" data-testid="playground-trace-problem">{{ traceProblem }}</p>
        </div>
        <footer>
          <TextInput v-model="traceId" mono size="sm" :placeholder="t('promptPlayground.or_load_it_from_a_trace')" class="trace-id" data-testid="playground-trace" @keydown.enter.prevent="loadTrace" />
          <Button size="sm" :disabled="loadingTrace || traceId.trim() === ''" data-testid="playground-load" @click="loadTrace">{{ t("promptPlayground.load") }}</Button>
          <span class="grow" />
          <Button variant="primary" :disabled="!canRun" data-testid="playground-run" @click="run">{{ running ? t("promptPlayground.running") : t("promptPlayground.run_in", { env: environmentName }) }}</Button>
        </footer>
      </section>

      <div v-if="original?.answer || outcomes.length > 0 || running" class="results" data-testid="playground-results">
        <section v-if="original?.answer" class="panel before" data-testid="playground-original">
          <header><b class="muted">{{ t("promptPlayground.before") }}</b><router-link :to="{ name: 'trace', params: { experimentId, traceId: original.traceId } }" class="link">{{ t("promptPlayground.open_its_trace") }}</router-link></header>
          <pre>{{ original.answer }}</pre>
        </section>
        <section v-for="o in outcomes" :key="o.version" class="panel" :data-testid="`playground-result-${o.version}`">
          <header>
            <b class="mono">v{{ o.version }}</b>
            <Pill v-if="o.result && !o.result.applied" :data-testid="`applied-${o.version}`" class="bad">{{ t("promptPlayground.not_applied") }}</Pill>
            <span v-if="o.result" class="faint mono small">{{ formatDuration(o.result.latencyMs) }}</span>
            <router-link v-if="o.result?.traceId" :to="{ name: 'trace', params: { experimentId, traceId: o.result.traceId } }" class="link">{{ t("promptPlayground.open_trace") }}</router-link>
          </header>
          <p v-if="o.error" class="warn small pad" :data-testid="`error-${o.version}`">{{ o.error }}</p>
          <template v-else-if="o.result">
            <p v-if="!o.result.applied" class="warn small pad" :data-testid="`not-applied-${o.version}`">
              {{ t("promptPlayground.the_agent_answered_without_asking_for") + " " }}<b>{{ t("promptPlayground.this_answer_is_not_from_v", { version: o.version }) }}</b>{{ t("promptPlayground.check_that_it_reads_the_prompt") }}
              <code>memtrace.prompts</code>{{ t("promptPlayground.that") + " " }}<code>MEMTRACE_ALLOW_PROMPT_OVERRIDE=true</code> {{ t("promptPlayground.and_that_the") }} <code>PromptOverrideMiddleware</code>{{ " " + t("promptPlayground.is_installed") }}
            </p>
            <pre>{{ o.result.reply }}</pre>
          </template>
          <p v-else class="faint small pad">{{ t("promptPlayground.running") }}</p>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.playground {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.faint {
  color: var(--mt-faint);
}
.grow {
  flex: 1;
}
.intro {
  margin: 0;
}
.step {
  margin-top: 6px;
}
.notice {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--mt-soft-2);
}
.muted {
  color: var(--mt-muted);
}
.small {
  margin: 0;
  font-size: var(--mt-fs-md);
}
.warn {
  margin: 0;
  color: var(--mt-warn-ink);
}
.pick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--mt-line);
  border-radius: 10px;
  background: var(--mt-card);
  overflow: hidden;
}
.panel > header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 16px;
  border-bottom: 1px solid var(--mt-line);
  font-size: var(--mt-fs-md);
}
.panel > .body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
}
.panel > footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: var(--mt-soft-2);
  border-top: 1px solid var(--mt-line-2);
}
.earlier {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 16px 0;
}
.turn {
  display: flex;
  align-items: center;
  gap: 10px;
}
.turn > :nth-child(2) {
  flex: 1;
}
.who {
  flex: none;
  width: 62px;
  padding: 2px 0;
  text-align: center;
  border-radius: 4px;
  background: var(--mt-soft);
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
  letter-spacing: 0.04em;
}

.note {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
}

.tag {
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--mt-soft);
  color: var(--mt-muted);
  font-size: var(--mt-fs-sm);
}
.trace-id {
  width: min(260px, 100%);
}
.results {
  display: flex;
  gap: 14px;
  align-items: stretch;
}
.results > .panel {
  flex: 1;
}
.results > .before {
  flex: none;
  width: min(260px, 100%);
  border-style: dashed;
  border-color: var(--mt-faint);
  background: transparent;
}
.panel pre {
  margin: 0;
  padding: 16px;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: inherit;
  font-size: var(--mt-fs-md);
  line-height: 1.6;
}
.before pre {
  color: var(--mt-muted);
}
.pad {
  padding: 12px 16px 0;
}
.link {
  margin-left: auto;
  color: var(--mt-accent-text);
  font-size: var(--mt-fs-sm);
  font-weight: 700;
}
.mt-pill.bad {
  background: var(--mt-err-bg);
  color: var(--mt-err-ink);
}

@media (max-width: 900px) {
  .results {
    flex-direction: column;
  }
  .results > .before {
    width: auto;
  }
}
</style>
