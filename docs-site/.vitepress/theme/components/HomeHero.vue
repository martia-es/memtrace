<script setup lang="ts">
import { computed } from "vue";
import { useData, withBase } from "vitepress";

const { lang } = useData();
const es = computed(() => lang.value === "es");
const t = (en: string, spanish: string) => (es.value ? spanish : en);
const link = (path: string) => withBase(es.value ? `/es${path}` : path);

type Feature = [en: string, es: string, path: string];
const areas: { name: [string, string]; items: Feature[] }[] = [
  { name: ["Observe", "Observar"], items: [
    ["Traces and comparison", "Trazas y comparación", "/platform/dashboard#traces"],
    ["Conversations", "Conversaciones", "/platform/dashboard#conversations"],
    ["Users", "Usuarios", "/library/users"],
    ["Cost and latency", "Coste y latencia", "/platform/dashboard#summary"],
    ["User feedback", "Feedback de usuarios", "/library/feedback"],
    ["Sandboxes", "Sandboxes", "/platform/sandboxes"],
    ["Errors explained", "Errores explicados", "/platform/dashboard#summary"],
  ] },
  { name: ["Integrate", "Integrar"], items: [
    ["Python and TypeScript SDKs", "SDK Python y TypeScript", "/library/installation"],
    ["LangChain and LangGraph", "LangChain y LangGraph", "/library/integrations#langchain-langgraph"],
    ["Pydantic AI", "Pydantic AI", "/library/integrations#pydantic-ai"],
    ["OpenAI Agents SDK", "OpenAI Agents SDK", "/library/integrations#openai-agents-sdk"],
    ["MCP tools and agents", "Herramientas MCP y agentes", "/library/tracing#mcp-tools"],
    ["Your own OTLP backend", "Tu propio backend OTLP", "/library/bring-your-own-backend"],
  ] },
  { name: ["Evaluate", "Evaluar"], items: [
    ["Datasets", "Datasets", "/platform/evaluation#datasets"],
    ["LLM judges", "Jueces LLM", "/library/evaluation#llm-as-judge-evaluators"],
    ["Noise measurement", "Medición de ruido", "/library/evaluation#measure-the-noise-of-an-evaluation"],
    ["Human review", "Revisión humana", "/platform/annotations"],
    ["Agreement with people", "Acuerdo con personas", "/platform/evaluation#agreement-with-human-labels"],
    ["Block PRs and MRs", "Bloqueo de PR y MR", "/platform/deploy-setup#block-pull-requests-that-fail-their-evaluation"],
  ] },
  { name: ["Improve", "Mejorar"], items: [
    ["Mem: rules from failures", "Mem: reglas desde fallos", "/platform/mem"],
    ["Effect of each rule", "Efecto de cada regla", "/platform/mem#is-the-rule-working"],
    ["Prompt registry", "Registro de prompts", "/platform/prompts"],
    ["Playground", "Playground", "/platform/prompts#try-it-test-a-version-in-the-real-agent"],
    ["Approvals", "Aprobaciones", "/platform/prompts#approvals-a-second-opinion-before-a-change"],
    ["Dependency map", "Mapa de dependencias", "/platform/prompts#dependency-map-of-the-whole-list"],
  ] },
  { name: ["Watch", "Vigilar"], items: [
    ["Alerts and budgets", "Alertas y presupuestos", "/platform/alerts"],
    ["Serious incidents", "Incidentes graves", "/platform/incidents"],
    ["Red team", "Red team", "/platform/agent-security#red-team-runs"],
    ["Production detectors", "Detectores en producción", "/platform/agent-security#detections-in-production"],
    ["Reports by email", "Informes por email", "/platform/reports"],
    ["Model pricing and quality", "Precios y calidad de modelos", "/platform/model-pricing"],
  ] },
  { name: ["Govern", "Gobernar"], items: [
    ["Assistants catalog", "Catálogo de asistentes", "/platform/assistants"],
    ["Deploys", "Despliegues", "/platform/deploy-setup"],
    ["Organizations and roles", "Organizaciones y roles", "/platform/access-control"],
    ["Single sign-on and SCIM", "SSO y SCIM", "/platform/access-control#your-identity-provider-entra-id-okta-sailpoint"],
    ["Audit and retention", "Auditoría y retención", "/platform/data-protection"],
    ["Personal data", "Datos personales", "/library/pii"],
  ] },
  { name: ["Operate", "Operar"], items: [
    ["Helm", "Helm", "/platform/operations#install-with-helm"],
    ["Backups", "Backups", "/platform/operations#backups-and-restore"],
    ["Ingestion with Kafka", "Ingesta con Kafka", "/platform/operations#the-ingestion-pipeline-kafka"],
    ["Monitoring", "Monitorización", "/platform/operations#monitoring-prometheus-and-grafana"],
    ["Query API", "API de consulta", "/platform/api"],
    ["Claude Code (MCP)", "Claude Code (MCP)", "/platform/mcp"],
  ] },
];

// datos ilustrativos de los dibujos
const tr = (pair: string[]) => (es.value ? pair[1] : pair[0]);
const spans = [
  { name: "weather_assistant", depth: 0, left: 0, width: 100, time: ["2.4 s", "2,4 s"], root: true },
  { name: "chat gemini-2.5-flash", depth: 1, left: 0, width: 21, time: ["0.5 s", "0,5 s"] },
  { name: "get_coordinates", depth: 1, left: 21, width: 8, time: ["0.2 s", "0,2 s"] },
  { name: "get_weather", depth: 1, left: 29, width: 13, time: ["0.3 s", "0,3 s"] },
  { name: "get_air_quality", depth: 1, left: 42, width: 42, time: ["1.0 s", "1,0 s"], bad: true },
  { name: "retry 2 · timeout", depth: 2, left: 63, width: 21, time: ["0.5 s", "0,5 s"], bad: true },
  { name: "chat gemini-2.5-flash", depth: 1, left: 84, width: 16, time: ["0.4 s", "0,4 s"] },
];
const frameworks: [string, string, string][] = [
  ["LangChain", "one line", "una línea"],
  ["LangGraph", "one line", "una línea"],
  ["Pydantic AI", "one line", "una línea"],
  ["OpenAI Agents", "one line", "una línea"],
  ["TypeScript", "npm", "npm"],
  ["OTLP", "your backend", "tu backend"],
];
const scores = [
  { name: ["Correct", "Correcta"], before: 62, after: 88 },
  { name: ["Picks the right tool", "Usa la herramienta buena"], before: 71, after: 90 },
  { name: ["Concise", "Concisa"], before: 84, after: 69 },
];
const spend = [18, 24, 22, 30, 28, 36, 34, 44, 48, 58, 66, 78];
const assistants = [
  { name: ["Weather assistant", "Weather assistant"], owner: ["Product team · 4 connections", "Equipo de producto · 4 conexiones"], risk: ["low risk", "riesgo bajo"], level: "low", pro: "ok" },
  { name: ["Order support", "Soporte de pedidos"], owner: ["Customer care · 7 connections", "Atención al cliente · 7 conexiones"], risk: ["high risk", "riesgo alto"], level: "high", pro: "bad" },
  { name: ["Internal search", "Buscador interno"], owner: ["Data · 2 connections", "Datos · 2 conexiones"], risk: ["medium risk", "riesgo medio"], level: "mid", pro: "ok" },
  { name: ["Legal assistant", "Asistente legal"], owner: ["Legal · 3 connections", "Legal · 3 conexiones"], risk: ["high risk", "riesgo alto"], level: "high", pro: "off" },
];
const nodes = [
  { name: ["Your agent", "Tu agente"], sub: "SDK · OTLP" },
  { name: ["Ingest", "Ingesta"], sub: "gateway" },
  { name: ["Kafka", "Kafka"], sub: "buffer" },
  { name: ["ClickHouse", "ClickHouse"], sub: "traces" },
  { name: ["API", "API"], sub: "query" },
  { name: ["Dashboard", "Dashboard"], sub: "web" },
];
</script>

<template>
  <div class="mt-home">
    <section class="mt-band ink mt-hero">
      <div class="mt-wrap">
        <h1>{{ t("Know why your agent failed.", "Sabe por qué falló tu agente.") }}<em>{{ t("And stop it happening again.", "Y que no vuelva a pasar.") }}</em></h1>
        <p>{{ t("Tracing, evaluation and learning for AI agents. Open source, on your own infrastructure.", "Trazas, evaluación y aprendizaje para agentes de IA. Código abierto y en tu propia infraestructura.") }}</p>
        <div class="mt-actions">
          <a class="mt-btn primary" :href="link('/library/quickstart')">{{ t("Instrument your agent", "Instrumenta tu agente") }}</a>
          <a class="mt-btn" :href="link('/platform/getting-started')">{{ t("Run the platform", "Arranca la plataforma") }}</a>
        </div>
        <div class="mt-fall" aria-hidden="true">
          <div class="mt-fall-head">
            <strong>{{ t("Is it safe to run in Madrid today?", "¿Se puede salir a correr hoy en Madrid?") }}</strong>
            <span><b>1 error</b>{{ t("2.4 s · $0.0008", "2,4 s · $0,0008") }}</span>
          </div>
          <div v-for="(s, i) in spans" :key="i" class="mt-span" :class="{ bad: s.bad, root: s.root }">
            <code :style="{ paddingLeft: s.depth * 16 + 'px' }">{{ es ? s.name.replace("retry", "reintento") : s.name }}</code>
            <i><u :style="{ left: s.left + '%', width: s.width + '%' }" /></i>
            <small>{{ tr(s.time) }}</small>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-band">
      <div class="mt-wrap">
        <div class="mt-text center">
          <span class="mt-kicker">{{ tr(areas[0].name) }}</span>
          <h2>{{ t("Every conversation, readable", "Cada conversación, legible") }}</h2>
          <p>{{ t("What was asked, what failed and what it cost, without reading JSON.", "Qué se preguntó, qué falló y cuánto costó, sin leer JSON.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[0].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div class="mt-card-box mt-three">
          <div>
            <strong>{{ t("What happened", "Lo que pasó") }}</strong>
            <p class="q">{{ t("Is it safe to run today?", "¿Se puede salir a correr hoy?") }}</p>
            <p class="a">{{ t("I have no air data, but the weather is on your side.", "No tengo datos del aire, pero el tiempo acompaña.") }}</p>
          </div>
          <div>
            <strong>{{ t("What failed", "Lo que falló") }}</strong>
            <p class="err"><b>{{ t("The air quality service took too long", "El servicio de calidad del aire tardó demasiado") }}</b>{{ t("12 conversations today", "12 conversaciones hoy") }}</p>
          </div>
          <div>
            <strong>{{ t("What it cost", "Lo que costó") }}</strong>
            <p class="big">{{ t("$0.0008", "$0,0008") }}</p>
            <span>{{ t("2.4 s · 2,055 tokens", "2,4 s · 2 055 tokens") }}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-band tint">
      <div class="mt-wrap mt-split">
        <div class="mt-text">
          <span class="mt-kicker">{{ tr(areas[1].name) }}</span>
          <h2>{{ t("Two lines and you see it all", "Dos líneas y ya ves todo") }}</h2>
          <p>{{ t("Python and TypeScript SDKs on OpenTelemetry. Your code does not change.", "SDK de Python y TypeScript sobre OpenTelemetry. Tu código no cambia.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[1].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div>
          <div class="mt-card-box mt-code">
            <small>agent.py</small>
<pre><span class="k">from</span> memtrace <span class="k">import</span> init_tracer, enable_langchain_instrumentation

init_tracer(service_name=<span class="s">"my-agent"</span>)
enable_langchain_instrumentation()</pre>
          </div>
          <div class="mt-fw">
            <div v-for="[name, en, spanish] in frameworks" :key="name" class="mt-card-box"><strong>{{ name }}</strong><span>{{ t(en, spanish) }}</span></div>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-band">
      <div class="mt-wrap mt-split flip">
        <div class="mt-text">
          <span class="mt-kicker">{{ tr(areas[2].name) }}</span>
          <h2>{{ t("If it gets worse, it does not ship", "Si empeora, no se publica") }}</h2>
          <p>{{ t("Compare prompts and models on your datasets and block the PR when something drops.", "Compara prompts y modelos sobre tus datasets y bloquea el PR cuando algo baja.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[2].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div class="mt-card-box mt-eval">
          <div class="head"><span>{{ t("Evaluator", "Evaluador") }}</span><span>prompt v3</span><span>prompt v4</span><span></span></div>
          <div v-for="s in scores" :key="s.after">
            <strong>{{ tr(s.name) }}</strong><span>{{ s.before }}%</span><span>{{ s.after }}%</span>
            <b :class="{ down: s.after < s.before }">{{ s.after > s.before ? "▲" : "▼" }} {{ Math.abs(s.after - s.before) }}</b>
          </div>
          <p><i>✕</i><strong>{{ t("PR #128 blocked", "PR #128 bloqueado") }}</strong><span>{{ t("“Concise” drops more than allowed", "«Concisa» baja más de lo permitido") }}</span></p>
        </div>
      </div>
    </section>

    <section class="mt-band teal">
      <div class="mt-wrap">
        <div class="mt-text center">
          <span class="mt-kicker">{{ tr(areas[3].name) }}</span>
          <h2>{{ t("Your agent learns from its failures", "Tu agente aprende de sus fallos") }}</h2>
          <p>{{ t("Mem proposes a rule, you decide and MemTrace checks whether it worked.", "Mem propone una regla, tú decides y MemTrace comprueba si funcionó.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[3].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div class="mt-steps">
          <div class="mt-card-box">
            <h3><small>01</small>{{ t("Mem detects", "Mem detecta") }}</h3>
            <p class="finding">{{ t("get_air_quality fails in 3 of every 10 questions about running", "get_air_quality falla en 3 de cada 10 preguntas sobre correr") }}</p>
            <span class="mt-tag bad">{{ t("128 conversations", "128 conversaciones") }}</span>
          </div>
          <div class="mt-card-box">
            <h3><small>02</small>{{ t("You approve", "Tú apruebas") }}</h3>
            <p class="rule">{{ t("“If there is no air quality data, say so and answer with the weather only.”", "«Si no hay calidad del aire, dilo y responde solo con el tiempo.»") }}</p>
            <span class="mt-fake"><i>{{ t("Approve", "Aprobar") }}</i><i>{{ t("Edit", "Editar") }}</i></span>
          </div>
          <div class="mt-card-box">
            <h3><small>03</small>{{ t("It gets measured", "Se mide") }}</h3>
            <div class="mt-effect"><span><i style="height: 100px" />{{ t("before 31%", "antes 31%") }}</span><span><i class="after" style="height: 26px" />{{ t("after 8%", "después 8%") }}</span></div>
            <span class="mt-tag ok">{{ t("Working", "Funciona") }}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-band">
      <div class="mt-wrap mt-split">
        <div class="mt-text">
          <span class="mt-kicker">{{ tr(areas[4].name) }}</span>
          <h2>{{ t("You find out before your users", "Te enteras antes que tus usuarios") }}</h2>
          <p>{{ t("Error, latency and cost alerts, incidents, red team and reports by email.", "Alertas de error, latencia y coste, incidentes, red team e informes por email.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[4].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div class="mt-card-box mt-spend">
          <div class="head"><strong>{{ t("Spend this month", "Gasto del mes") }}</strong><code>{{ t("$412 of $500", "$412 de $500") }}</code></div>
          <div class="chart" aria-hidden="true">
            <i v-for="(h, i) in spend" :key="i" :class="{ over: h > 55 }" :style="{ height: h * 2.6 + 'px' }" />
            <span>{{ t("budget", "presupuesto") }}</span>
          </div>
          <p><b>{{ t("Alert", "Alerta") }}</b>{{ t("At this pace you pass the budget on the 27th. Email sent to 3 people.", "A este ritmo superas el presupuesto el día 27. Email enviado a 3 personas.") }}</p>
        </div>
      </div>
    </section>

    <section class="mt-band tint">
      <div class="mt-wrap mt-split flip">
        <div class="mt-text">
          <span class="mt-kicker">{{ tr(areas[5].name) }}</span>
          <h2>{{ t("All your assistants in one catalog", "Todos tus asistentes en un catálogo") }}</h2>
          <p>{{ t("Who owns each one, its risk, what it connects to and who can use it.", "Quién es el dueño, qué riesgo tiene, a qué se conecta y quién puede usarlo.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[5].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div class="mt-agents">
          <div v-for="a in assistants" :key="a.name[0]" class="mt-card-box">
            <div class="top"><strong>{{ tr(a.name) }}</strong><span class="mt-tag" :class="a.level">{{ tr(a.risk) }}</span></div>
            <small>{{ tr(a.owner) }}</small>
            <div class="envs"><span>dev</span><span>pre</span><span :class="a.pro">pro</span></div>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-band ink">
      <div class="mt-wrap">
        <div class="mt-text center">
          <span class="mt-kicker">{{ tr(areas[6].name) }}</span>
          <h2>{{ t("Your infrastructure, your data", "En tu infraestructura, tus datos") }}</h2>
          <p>{{ t("Helm, backups, monitoring and access from Claude Code.", "Helm, backups, monitorización y acceso desde Claude Code.") }}</p>
          <ul class="mt-links"><li v-for="[en, spanish, path] in areas[6].items" :key="path + en"><a :href="link(path)">{{ t(en, spanish) }} →</a></li></ul>
        </div>
        <div class="mt-flow">
          <div v-for="n in nodes" :key="n.sub"><strong>{{ tr(n.name) }}</strong><small>{{ n.sub }}</small></div>
        </div>
      </div>
    </section>

    <footer class="mt-wrap mt-footer">
      <strong>MemTrace</strong>
      <span><a :href="link('/library/')">{{ t("Library", "Librería") }} →</a><a :href="link('/platform/')">{{ t("Platform", "Plataforma") }} →</a></span>
    </footer>
  </div>
</template>
