// Escenario de k6 para la ingesta: manda por OTLP/HTTP (JSON) lotes de trazas como las de un agente real (5 spans:
// agente, 2 búsquedas, 1 llamada al modelo y 1 validación), a un ritmo fijo de trazas por segundo.
// Lo lanza run_ingest.py, que pone BASES (un túnel por copia de ingest, separados por comas), API_KEY, SERVICE, LEVEL, RATE (trazas/s), BATCH (trazas por petición) y DURATION.
import http from "k6/http";
import exec from "k6/execution";
import { Counter } from "k6/metrics";

const BATCH = Number(__ENV.BATCH);
const BASES = __ENV.BASES.split(",");
const sent = new Counter("spans_sent");
const failed = new Counter("requests_failed");

export const options = {
  discardResponseBodies: true,
  scenarios: {
    agents: {
      executor: "constant-arrival-rate",
      rate: Number(__ENV.RATE),
      timeUnit: `${BATCH}s`, // RATE trazas/s = RATE peticiones cada BATCH segundos
      duration: __ENV.DURATION,
      preAllocatedVUs: 300, // con pocos, k6 se salta envíos mientras crea usuarios y parece que falla el sistema
      maxVUs: 500,
      gracefulStop: "30s",
    },
  },
  summaryTrendStats: ["med", "p(95)", "max"],
};

const HEX = "0123456789abcdef";
function hex(length) {
  let out = "";
  for (let i = 0; i < length; i++) out += HEX[(Math.random() * 16) | 0];
  return out;
}

const text = (key, value) => ({ key, value: { stringValue: value } });
const num = (key, value) => ({ key, value: { intValue: String(value) } });

const STEPS = [
  { name: "Agent_Execution", type: "agent", offset: 0, ms: 900, attrs: [text("gen_ai.operation.name", "invoke_agent")] },
  { name: "Search_Knowledge_Base", type: "tool", offset: 10, ms: 120, attrs: [text("gen_ai.tool.name", "search_docs")] },
  { name: "Rank_Documents", type: "tool", offset: 140, ms: 90, attrs: [text("gen_ai.tool.name", "rank_docs")] },
  {
    name: "Generate_Response",
    type: "llm",
    offset: 240,
    ms: 600,
    attrs: [
      text("gen_ai.operation.name", "chat"),
      text("gen_ai.provider.name", "test"),
      text("gen_ai.request.model", "gpt-4o"),
      num("gen_ai.usage.input_tokens", 320),
      num("gen_ai.usage.output_tokens", 180),
      text("gen_ai.input.messages", JSON.stringify([{ role: "user", content: "What are the latest trends in AI? ".repeat(5) }])),
      text("gen_ai.output.messages", JSON.stringify([{ role: "assistant", content: "Generated answer based on documents. ".repeat(8) }])),
    ],
  },
  { name: "Validate_Output", type: "tool", offset: 850, ms: 40, attrs: [text("gen_ai.tool.name", "validate")] },
];

// nanosegundos como texto: no caben en un número de JavaScript
const nanos = (ms) => `${ms}000000`;

function trace(now) {
  const traceId = hex(32);
  const root = hex(16);
  return STEPS.map((step, i) => ({
    traceId,
    spanId: i === 0 ? root : hex(16),
    parentSpanId: i === 0 ? "" : root,
    name: step.name,
    kind: 1,
    startTimeUnixNano: nanos(now - 900 + step.offset),
    endTimeUnixNano: nanos(now - 900 + step.offset + step.ms),
    attributes: [text("memtrace.step_type", step.type), ...step.attrs],
  }));
}

export default function () {
  const now = Date.now();
  const spans = [];
  for (let i = 0; i < BATCH; i++) spans.push(...trace(now));
  const body = JSON.stringify({
    resourceSpans: [
      {
        resource: { attributes: [text("service.name", __ENV.SERVICE)] },
        scopeSpans: [{ scope: { name: __ENV.LEVEL }, spans }],
      },
    ],
  });
  const base = BASES[exec.scenario.iterationInTest % BASES.length]; // por turnos entre las copias
  const res = http.post(`${base}/api/v1/ingest/v1/traces`, body, {
    headers: { "content-type": "application/json", authorization: `Bearer ${__ENV.API_KEY}` },
  });
  if (res.status === 200) sent.add(spans.length);
  else failed.add(1);
}
