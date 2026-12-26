<script setup lang="ts">
import { computed, ref } from "vue";
import { useData, withBase } from "vitepress";

const { lang } = useData();
const es = computed(() => lang.value === "es");
const t = (en: string, spanish: string) => (es.value ? spanish : en);
const link = (path: string) => withBase(es.value ? `/es${path}` : path);

const copied = ref(false);
const install = "pip install memtrace-ai";

async function copy() {
  try {
    await navigator.clipboard.writeText(install);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1800);
  } catch {
    /* clipboard not available: the command is selectable anyway */
  }
}

// Daily cost bars of the "Read" tile; the highlighted one is the spike that fires a budget alert.
const bars = [34, 46, 40, 62, 88, 58, 50];
</script>

<template>
  <div class="mt-home">
    <section class="mt-hero">
      <h1>{{ t('See what your', 'Mira lo que tus') }}<br />{{ t('agents', 'agentes') }} <em>{{ t('really do.', 'hacen de verdad.') }}</em></h1>
      <div class="mt-hero-row">
        <p class="mt-lead">
          {{ t('Observability, evaluation and governance for AI assistants. Open source, OpenTelemetry-native, self-hosted.', 'Observabilidad, evaluación y gobierno para asistentes de IA. Código abierto, nativo de OpenTelemetry y alojado por ti.') }}
        </p>
        <div class="mt-actions">
          <a class="mt-btn primary" :href="link('/library/quickstart')">{{ t('Instrument your agent', 'Instrumenta tu agente') }}</a>
          <a class="mt-btn" :href="link('/platform/getting-started')">{{ t('Run the platform', 'Arranca la plataforma') }}</a>
          <button class="mt-install" type="button" :aria-label="`${t('Copy', 'Copiar')} ${install}`" @click="copy">
            <span>$</span><code>{{ install }}</code><small>{{ copied ? t("Copied", "Copiado") : t("Copy", "Copiar") }}</small>
          </button>
        </div>
      </div>
    </section>

    <section class="mt-bento" :aria-label="t('What MemTrace does', 'Qué hace MemTrace')">
      <div class="mt-grid3">
        <a class="mt-tile" :href="link('/library/quickstart')">
          <span class="mt-kicker">Trace</span>
          <strong>{{ t('Three lines, every call.', 'Tres líneas, todas las llamadas.') }}</strong>
          <pre class="mt-code"><span class="k">from</span> memtrace <span class="k">import</span> init_tracer, trace_step

init_tracer(service_name=<span class="s">"my-agent"</span>)

<span class="c">@trace_step(name="search", step_type="tool")</span>
<span class="k">def</span> search(query): ...</pre>
        </a>

        <a class="mt-tile" :href="link('/platform/dashboard')">
          <span class="mt-kicker">Dashboard</span>
          <strong>{{ t('Cost and latency, by assistant.', 'Coste y latencia, por asistente.') }}</strong>
          <div class="mt-bars" aria-hidden="true">
            <i v-for="(h, i) in bars" :key="i" :class="{ hot: h === 88 }" :style="{ height: h + '%', animationDelay: i * 0.05 + 's' }" />
          </div>
          <p class="mt-foot"><b>{{ t('Spike', 'Pico') }}</b> · {{ t('budget alert sent by email and in-app', 'alerta de presupuesto enviada por email y en la app') }}</p>
        </a>

        <a class="mt-tile light" :href="link('/platform/annotations')">
          <span class="mt-kicker">{{ t('Review', 'Revisión') }}</span>
          <strong>{{ t('Two profiles, one inbox.', 'Dos perfiles, una bandeja.') }}</strong>
          <div class="mt-rows">
            <div><span>{{ t('“Is it safe to run today?”', '“¿Se puede salir a correr hoy?”') }}</span><b class="bad">2 / 5</b></div>
            <div><span>{{ t('“Cancel my order”', '“Cancela mi pedido”') }}</span><b class="ok">5 / 5</b></div>
          </div>
          <div class="mt-pills">
            <span>{{ t('Business · rate', 'Negocio · valorar') }}</span><span class="dark">{{ t('Technical · promote to dataset', 'Técnico · pasar a dataset') }}</span>
          </div>
        </a>
      </div>

      <a class="mt-tile mt-read" :href="link('/platform/dashboard')">
        <div class="mt-read-head">
          <div>
            <span class="mt-kicker">{{ t('Read', 'Leer') }}</span>
            <strong>{{ t('Conversations, not JSON.', 'Conversaciones, no JSON.') }}</strong>
          </div>
          <p>{{ t('The same trace, read by a person: what was asked, what failed, what was answered and where the time went.', 'La misma trace, leída por una persona: qué se preguntó, qué falló, qué se respondió y en qué se fue el tiempo.') }}</p>
        </div>
        <div class="mt-read-body">
          <div class="mt-raw">
            <span class="mt-label bad">{{ t('Raw spans', 'Spans en bruto') }}</span>
            <pre aria-hidden="true">{"name":"chat gemini-2.5-flash","kind":3,
 "attributes":[
  {"key":"gen_ai.request.model","value":{"stringValue":"gemini-2.5-flash"}},
  {"key":"gen_ai.usage.input_tokens","value":{"intValue":"1843"}},
  {"key":"gen_ai.prompt.0.role","value":{"stringValue":"user"}},
  {"key":"gen_ai.prompt.0.content","value":{"stringValue":"Is it safe…"}}],
 "events":[{"name":"gen_ai.choice","attributes":[…]}],
 "status":{"code":1}}
{"name":"execute_tool get_air_quality","kind":1,
 "attributes":[
  {"key":"gen_ai.tool.name","value":{"stringValue":"get_air_quality"}},
  {"key":"error.type","value":{"stringValue":"TimeoutError"}}],
 "status":{"code":2,"message":"timeout after 10s"}}
{"name":"chat gemini-2.5-flash","kind":3,
 "attributes":[
  {"key":"gen_ai.usage.output_tokens","value":{"intValue":"212"}},
  {"key":"gen_ai.completion.0.content","value":{"stringValue":"Air…</pre>
          </div>
          <div class="mt-chat">
            <span class="mt-label ok">{{ t('With MemTrace', 'Con MemTrace') }}</span>
            <div class="mt-msg user">{{ t('Is it safe to run in Madrid today?', '¿Se puede salir a correr hoy en Madrid?') }}</div>
            <div class="mt-toolerr"><code>get_air_quality</code><b>{{ t('failed · timeout after 10s', 'falló · timeout tras 10s') }}</b><small>{{ t('2 retries', '2 reintentos') }}</small></div>
            <div class="mt-msg bot">{{ t('Air quality data isn’t available right now. The weather looks fine, light wind and mild temperatures, so a short run should be OK.', 'Ahora mismo no hay datos de calidad del aire. El tiempo pinta bien, con poco viento y temperatura suave, así que una carrera corta debería ir bien.') }}</div>
            <div class="mt-timeline">
              <small>{{ t('Where this turn spent its time', 'En qué se fue el tiempo de este turno') }}</small>
              <div><i style="flex: 20" /><i style="flex: 14" class="b" /><i style="flex: 30" class="hot" /><i style="flex: 30" /><i style="flex: 6" class="k" /></div>
              <p><span>{{ t('plan', 'plan') }}</span><span>{{ t('weather', 'tiempo') }}</span><span class="bad">{{ t('air quality (failed)', 'calidad del aire (falló)') }}</span><span>{{ t('answer', 'respuesta') }}</span></p>
            </div>
          </div>
        </div>
      </a>

      <div class="mt-row2">
        <a class="mt-tile mt-eval" :href="link('/platform/evaluation')">
          <div>
            <span class="mt-kicker">{{ t('Evaluate', 'Evaluar') }}</span>
            <strong>{{ t('Know before you ship.', 'Compruébalo antes de publicar.') }}</strong>
            <p>{{ t('Run a dataset against a new prompt and compare it with the last run, evaluator by evaluator.', 'Ejecuta un dataset con un prompt nuevo y compáralo con la última ejecución, evaluador a evaluador.') }}</p>
          </div>
          <div class="mt-compare" aria-hidden="true">
            <div><span>v1</span><i><u style="width: 62%" /></i><b>62%</b></div>
            <div><span>v2</span><i><u class="up" style="width: 81%" /></i><b class="up">81%</b></div>
            <small>{{ t('Illustrative numbers', 'Cifras ilustrativas') }}</small>
          </div>
        </a>

        <a class="mt-tile hot" :href="link('/platform/assistants')">
          <span class="mt-kicker">{{ t('Govern', 'Gobernar') }}</span>
          <strong>{{ t('A catalog of every assistant.', 'Un catálogo de todos los asistentes.') }}</strong>
          <div class="mt-pills">
            <span class="dark">production</span><span>staging</span><span>MCP · tools</span><span>roles</span>
          </div>
        </a>
      </div>
    </section>
  </div>
</template>
