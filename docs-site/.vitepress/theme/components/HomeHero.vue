<script setup lang="ts">
import { computed, ref } from "vue";
import { useData, withBase } from "vitepress";

const { lang } = useData();
const es = computed(() => lang.value === "es");
const t = (en: string, spanish: string) => (es.value ? spanish : en);
const link = (path: string) => withBase(es.value ? `/es${path}` : path);

const tab = ref<"python" | "typescript">("python");

// iconos de trazo de las áreas
const icons = {
  trace: "M4 6h9M8 12h12M6 18h7",
  plug: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.8 2.8-2.4-.6-.6-2.4z",
  eval: "M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 3h8",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  watch: "M5 20V11M12 20V4M19 20v-7",
  gov: "M12 3l8 3v6c0 4.5-3.2 8.3-8 9-4.8-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
  ops: "M5 8h14v10H5zM12 4v4M9 13h.01M15 13h.01",
};

type Feature = [en: string, es: string, path: string];
const areas: { icon: keyof typeof icons; name: [string, string]; hint: [string, string]; items: Feature[] }[] = [
  { icon: "trace", name: ["Observe", "Observar"], hint: ["What your agent did.", "Qué hizo tu agente."], items: [
    ["Traces and comparison", "Trazas y comparación", "/platform/dashboard#traces"],
    ["Conversations", "Conversaciones", "/platform/dashboard#conversations"],
    ["Users", "Usuarios", "/library/users"],
    ["Cost and latency", "Coste y latencia", "/platform/dashboard#summary"],
    ["User feedback", "Feedback de usuarios", "/library/feedback"],
    ["Sandboxes", "Sandboxes", "/platform/sandboxes"],
    ["Errors explained", "Errores explicados", "/platform/dashboard#summary"],
  ] },
  { icon: "plug", name: ["Integrate", "Integrar"], hint: ["From your own code.", "Desde tu propio código."], items: [
    ["Python and TypeScript SDKs", "SDK Python y TypeScript", "/library/installation"],
    ["LangChain and LangGraph", "LangChain y LangGraph", "/library/integrations#langchain-langgraph"],
    ["Pydantic AI", "Pydantic AI", "/library/integrations#pydantic-ai"],
    ["OpenAI Agents SDK", "OpenAI Agents SDK", "/library/integrations#openai-agents-sdk"],
    ["MCP tools and agents", "Herramientas MCP y agentes", "/library/tracing#mcp-tools"],
    ["Your own OTLP backend", "Tu propio backend OTLP", "/library/bring-your-own-backend"],
  ] },
  { icon: "eval", name: ["Evaluate", "Evaluar"], hint: ["Before you ship.", "Antes de publicar."], items: [
    ["Datasets", "Datasets", "/platform/evaluation#datasets"],
    ["LLM judges", "Jueces LLM", "/library/evaluation#llm-as-judge-evaluators"],
    ["Noise measurement", "Medición de ruido", "/library/evaluation#measure-the-noise-of-an-evaluation"],
    ["Human review", "Revisión humana", "/platform/annotations"],
    ["Agreement with people", "Acuerdo con personas", "/platform/evaluation#agreement-with-human-labels"],
    ["Block PRs and MRs", "Bloqueo de PR y MR", "/platform/deploy-setup#block-pull-requests-that-fail-their-evaluation"],
  ] },
  { icon: "spark", name: ["Improve", "Mejorar"], hint: ["Learn from failures.", "Aprender de los fallos."], items: [
    ["Mem: rules from failures", "Mem: reglas desde fallos", "/platform/mem"],
    ["Effect of each rule", "Efecto de cada regla", "/platform/mem#is-the-rule-working"],
    ["Prompt registry", "Registro de prompts", "/platform/prompts"],
    ["Playground", "Playground", "/platform/prompts#try-it-test-a-version-in-the-real-agent"],
    ["Approvals", "Aprobaciones", "/platform/prompts#approvals-a-second-opinion-before-a-change"],
    ["Dependency map", "Mapa de dependencias", "/platform/prompts#dependency-map-of-the-whole-list"],
  ] },
  { icon: "watch", name: ["Watch", "Vigilar"], hint: ["Find out in time.", "Enterarte a tiempo."], items: [
    ["Alerts and budgets", "Alertas y presupuestos", "/platform/alerts"],
    ["Serious incidents", "Incidentes graves", "/platform/incidents"],
    ["Red team", "Red team", "/platform/agent-security#red-team-runs"],
    ["Production detectors", "Detectores en producción", "/platform/agent-security#detections-in-production"],
    ["Reports by email", "Informes por email", "/platform/reports"],
    ["Model pricing and quality", "Precios y calidad de modelos", "/platform/model-pricing"],
  ] },
  { icon: "gov", name: ["Govern", "Gobernar"], hint: ["Who can do what.", "Quién puede qué."], items: [
    ["Assistants catalog", "Catálogo de asistentes", "/platform/assistants"],
    ["Deploys", "Despliegues", "/platform/deploy-setup"],
    ["Organizations and roles", "Organizaciones y roles", "/platform/access-control"],
    ["Single sign-on and SCIM", "SSO y SCIM", "/platform/access-control#your-identity-provider-entra-id-okta-sailpoint"],
    ["Audit and retention", "Auditoría y retención", "/platform/data-protection"],
    ["Personal data", "Datos personales", "/library/pii"],
  ] },
  { icon: "ops", name: ["Operate", "Operar"], hint: ["On your own infrastructure.", "En tu infraestructura."], items: [
    ["Helm", "Helm", "/platform/operations#install-with-helm"],
    ["Backups", "Backups", "/platform/operations#backups-and-restore"],
    ["Ingestion with Kafka", "Ingesta con Kafka", "/platform/operations#the-ingestion-pipeline-kafka"],
    ["Monitoring", "Monitorización", "/platform/operations#monitoring-prometheus-and-grafana"],
    ["Query API", "API de consulta", "/platform/api"],
    ["Claude Code (MCP)", "Claude Code (MCP)", "/platform/mcp"],
  ] },
];

// datos ilustrativos de la vista de producto
const conversations = [
  { title: ["Is it safe to run today?", "¿Se puede salir a correr hoy?"], meta: ["now · 1 error", "ahora · 1 error"], bad: true },
  { title: ["Will it rain on Saturday?", "¿Lloverá el sábado?"], meta: ["4 min ago · 1.1 s", "hace 4 min · 1,1 s"] },
  { title: ["Air quality in Seville", "Calidad del aire en Sevilla"], meta: ["12 min ago · 1.8 s", "hace 12 min · 1,8 s"] },
  { title: ["Do I need an umbrella?", "¿Necesito paraguas?"], meta: ["26 min ago · 0.9 s", "hace 26 min · 0,9 s"] },
];
const steps = [
  { name: "plan", time: ["0.5 s", "0,5 s"], left: 0, width: 20 },
  { name: "get_weather", time: ["0.3 s", "0,3 s"], left: 20, width: 14 },
  { name: "get_air_quality", time: ["1.0 s", "1,0 s"], left: 34, width: 40, bad: true },
  { name: "answer", time: ["0.6 s", "0,6 s"], left: 74, width: 26 },
];
const tr = (pair: string[]) => (es.value ? pair[1] : pair[0]);
</script>

<template>
  <div class="mt-home">
    <section class="mt-hero">
      <h1>{{ t("See what your agents", "Mira lo que tus agentes") }} <em>{{ t("really do", "hacen de verdad") }}</em></h1>
      <p>{{ t("Observability, evaluation and governance for AI assistants. Open source, built on OpenTelemetry and self-hosted.", "Observabilidad, evaluación y gobierno para asistentes de IA. Código abierto, sobre OpenTelemetry y alojado por ti.") }}</p>
      <div class="mt-actions">
        <a class="mt-btn primary" :href="link('/library/quickstart')">{{ t("Instrument your agent", "Instrumenta tu agente") }}</a>
        <a class="mt-btn" :href="link('/platform/getting-started')">{{ t("Run the platform", "Arranca la plataforma") }}</a>
      </div>
    </section>

    <figure class="mt-app" :aria-label="t('Example of a conversation in MemTrace', 'Ejemplo de una conversación en MemTrace')">
      <div class="mt-app-head">
        <strong>Weather assistant</strong><span class="mt-env">production</span>
        <span class="mt-app-meta">gemini-2.5-flash · {{ t("2.4 s · 2,055 tokens", "2,4 s · 2 055 tokens") }}</span>
      </div>
      <div class="mt-app-body">
        <div class="mt-app-list">
          <small>{{ t("Conversations", "Conversaciones") }}</small>
          <div v-for="(c, i) in conversations" :key="i" class="mt-conv" :class="{ active: i === 0, bad: c.bad }">
            <span>{{ tr(c.title) }}</span><em>{{ tr(c.meta) }}</em>
          </div>
        </div>
        <div class="mt-app-chat">
          <p class="user">{{ t("Is it safe to run in Madrid today?", "¿Se puede salir a correr hoy en Madrid?") }}</p>
          <p class="fail">get_air_quality · timeout · {{ t("2 retries", "2 reintentos") }}</p>
          <p class="bot">{{ t("Air quality data isn't available right now. The weather looks fine, with light wind and mild temperatures, so a short run should be OK.", "Ahora mismo no hay datos de calidad del aire. El tiempo pinta bien, con poco viento y temperatura suave: una carrera corta debería ir bien.") }}</p>
          <div class="mt-scores">
            <small>{{ t("Rating", "Valoración") }}</small>
            <div><span>{{ t("Concise", "Concisa") }}</span><i><u style="width: 80%" /></i><em>4 / 5</em></div>
            <div><span>{{ t("Tone", "Tono") }}</span><i><u style="width: 100%" /></i><em>5 / 5</em></div>
          </div>
        </div>
        <div class="mt-app-steps">
          <small>{{ t("Steps", "Pasos") }}</small>
          <div v-for="s in steps" :key="s.name" class="mt-step" :class="{ bad: s.bad }">
            <span>{{ s.name }}</span><em>{{ tr(s.time) }}</em>
            <i><u :style="{ left: s.left + '%', width: s.width + '%' }" /></i>
          </div>
          <div class="mt-cost"><span>{{ t("Cost", "Coste") }}</span><em>{{ t("$0.0008", "$0,0008") }}</em></div>
        </div>
      </div>
    </figure>

    <section class="mt-areas">
      <h2>{{ t("Everything MemTrace does", "Todo lo que hace MemTrace") }}</h2>
      <p>{{ t("Seven areas, from the first trace to operations.", "Siete áreas, de la primera traza a la operación.") }}</p>
      <div v-for="a in areas" :key="a.icon" class="mt-area">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[a.icon]" /></svg>
        <div><h3>{{ tr(a.name) }}</h3><span>{{ tr(a.hint) }}</span></div>
        <ul>
          <li v-for="[en, spanish, path] in a.items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }}</a></li>
        </ul>
      </div>
    </section>

    <section class="mt-start">
      <div>
        <h2>{{ t("Start in five minutes", "Empieza en cinco minutos") }}</h2>
        <p>{{ t("Install the library and add a few lines to your agent.", "Instala la librería y añade unas líneas a tu agente.") }}</p>
        <ol>
          <li><strong>{{ t("Install", "Instala") }}</strong><span>{{ tab === "python" ? "pip install memtrace-ai" : "npm install @memtrace-ai/sdk" }}</span></li>
          <li><strong>{{ t("Initialize", "Inicializa") }}</strong><span>{{ t("One call when your agent starts.", "Una llamada al arrancar tu agente.") }}</span></li>
          <li><strong>{{ t("Look", "Míralo") }}</strong><span>{{ t("The first trace shows up in the dashboard.", "La primera traza aparece en el dashboard.") }}</span></li>
        </ol>
      </div>
      <div class="mt-code">
        <div class="mt-tabs">
          <button type="button" :class="{ active: tab === 'python' }" :aria-pressed="tab === 'python'" @click="tab = 'python'">Python</button>
          <button type="button" :class="{ active: tab === 'typescript' }" :aria-pressed="tab === 'typescript'" @click="tab = 'typescript'">TypeScript</button>
        </div>
        <pre v-if="tab === 'python'"><span class="k">from</span> memtrace <span class="k">import</span> init_tracer, trace_step

init_tracer(service_name=<span class="s">"my-agent"</span>)

@trace_step(name=<span class="s">"search"</span>, step_type=<span class="s">"tool"</span>)
<span class="k">def</span> search(query):
    ...</pre>
        <pre v-else><span class="k">import</span> { initTracer, traceStep } <span class="k">from</span> <span class="s">"@memtrace-ai/sdk"</span>;

initTracer({ serviceName: <span class="s">"my-agent"</span> });

<span class="k">const</span> search = traceStep(
  { name: <span class="s">"search"</span>, stepType: <span class="s">"tool"</span> },
  <span class="k">async</span> (query: <span class="k">string</span>) =&gt; { <span class="c">/* ... */</span> },
);</pre>
      </div>
    </section>

    <footer class="mt-footer">
      <strong>MemTrace</strong>
      <span><a :href="link('/library/')">{{ t("Library", "Librería") }} →</a><a :href="link('/platform/')">{{ t("Platform", "Plataforma") }} →</a></span>
    </footer>
  </div>
</template>
