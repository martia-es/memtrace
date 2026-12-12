// Escenario de k6: cada usuario virtual se comporta como una persona con el dashboard abierto.
// Abre el overview, deja el «En vivo» refrescando, entra en la lista de conversaciones y abre una.
// Lo lanza run_read.py, que pone BASE, EXPERIMENT, SESSION, USERS, DURATION y REFRESH.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE;
const EXPERIMENT = __ENV.EXPERIMENT;
const REFRESH = Number(__ENV.REFRESH || 30);
const E = `${BASE}/api/v1/experiments/${EXPERIMENT}`;

const CALLS = [
  "me", "experiments", "overview", "low-rated", "feedback", "errors", "alerts", "runs", "queues", "reports",
  "conversations", "revisions", "ratings", "transcript", "trace",
];

// Un umbral que siempre pasa por llamada: así k6 guarda el p95 de cada una en el resumen.
const thresholds = {};
for (const call of CALLS) thresholds[`http_req_duration{call:${call}}`] = ["p(95)>=0"];

export const options = {
  scenarios: { people: { executor: "constant-vus", vus: Number(__ENV.USERS), duration: __ENV.DURATION, gracefulStop: "15s" } },
  summaryTrendStats: ["avg", "med", "p(95)", "max"],
  thresholds,
};

// La mayoría mira la última hora; unos pocos, rangos largos.
function range() {
  const r = Math.random();
  const hours = r < 0.7 ? 1 : r < 0.85 ? 24 : r < 0.95 ? 24 * 7 : 24 * 30;
  const to = new Date();
  return `from=${new Date(to.getTime() - hours * 3600e3).toISOString()}&to=${to.toISOString()}`;
}

const params = (call) => ({ tags: { call }, headers: { cookie: `authjs.session-token=${__ENV.SESSION}` }, timeout: "30s" });
const req = (call, url) => ["GET", url, null, params(call)];

function batch(calls) {
  const responses = http.batch(calls);
  for (const r of responses) check(r, { "status 200": (x) => x.status === 200 });
  return responses;
}

const liveCalls = (q) => [
  req("overview", `${E}/metrics/overview?${q}`),
  req("errors", `${E}/errors/overview?${q}`),
  req("low-rated", `${E}/annotations/low-rated?${q}`),
  req("feedback", `${E}/feedback/overview?${q}`),
  req("alerts", `${E}/alerts`),
];

const listCalls = (q) => [
  req("conversations", `${E}/conversations?${q}&limit=50`),
  req("overview", `${E}/metrics/overview?${q}`),
];

export default function () {
  // que no entren todos a la vez
  if (__ITER === 0) sleep(Math.random() * Math.min(REFRESH, 20));
  const q = range();

  // abrir el overview
  batch([
    req("me", `${BASE}/api/v1/me`),
    req("experiments", `${BASE}/api/v1/experiments`),
    req("runs", `${E}/runs`),
    req("queues", `${E}/annotation-queues?includeArchived=false`),
    req("reports", `${E}/reports`),
    ...liveCalls(q),
  ]);
  sleep(REFRESH);
  batch(liveCalls(q));
  sleep(REFRESH * Math.random());

  // lista de conversaciones
  const [list] = batch([...listCalls(q), req("revisions", `${E}/revisions?${q}`)]);
  const items = list.status === 200 ? list.json("items") || [] : [];
  if (items.length) {
    const ids = items.map((c) => c.conversationId);
    batch([req("ratings", `${E}/feedback/ratings?conversationIds=${ids.join(",")}`)]);
    sleep(5 + Math.random() * 10);

    // abrir una conversación y una de sus trazas
    const id = encodeURIComponent(ids[Math.floor(Math.random() * ids.length)]);
    const [transcript] = batch([req("transcript", `${E}/conversations/${id}/transcript`)]);
    const traceId = transcript.status === 200 ? transcript.json("turns.0.traceId") : null;
    sleep(5 + Math.random() * 10);
    if (traceId) batch([req("trace", `${E}/traces/${traceId}`)]);
  }
  sleep(REFRESH);
  batch(listCalls(q));
  sleep(REFRESH * Math.random());
}
