import { tr } from "./translate";
/** Genera el script y el `.env` de una evaluación offline desde el dashboard. Sin Vue ni HTTP. */

export type EvalMetricId =
  | "exact_match"
  | "contains"
  | "is_json"
  | "regex_match"
  | "numeric_close"
  | "max_latency"
  | "correctness"
  | "relevance"
  | "criterion"
  | "similarity";

/** Lo que el usuario escribe para las métricas que lo necesitan. Los números llegan como texto del campo. */
export interface EvalMetricParams {
  pattern: string;
  tolerance: string;
  seconds: string;
  criterionName: string;
  criterionText: string;
  /** true = nota de 1 a 5; false = sí/no */
  criterionScale: boolean;
}

export const DEFAULT_METRIC_PARAMS: EvalMetricParams = {
  pattern: "",
  tolerance: "0",
  seconds: "5",
  criterionName: "",
  criterionText: "",
  criterionScale: false,
};

export interface EvalMetric {
  id: EvalMetricId;
  group: "rules" | "judge" | "embeddings";
  label: string;
  description: string;
  /** expresión Python que se pasa a `evaluators=[...]`; `judge` es el cliente que declara el script */
  python: (params: EvalMetricParams) => string;
}

export const EVAL_METRICS: EvalMetric[] = [
  { id: "exact_match", group: "rules", label: "exact_match", get description() { return tr("eval-script.output_equals_expected"); }, python: () => "evaluation.exact_match" },
  { id: "contains", group: "rules", label: "contains", get description() { return tr("eval-script.expected_is_in_the_output"); }, python: () => "evaluation.contains" },
  { id: "is_json", group: "rules", label: "is_json", get description() { return tr("eval-script.output_is_valid_json"); }, python: () => "evaluation.IsJson()" },
  { id: "regex_match", group: "rules", label: "regex_match", get description() { return tr("eval-script.pattern_is_found"); }, python: (p) => `evaluation.RegexMatch(${py(p.pattern)})` },
  { id: "numeric_close", group: "rules", label: "numeric_close", get description() { return tr("eval-script.numbers_within_a_margin"); }, python: (p) => `evaluation.NumericClose(tolerance=${Number(p.tolerance)})` },
  { id: "max_latency", group: "rules", label: "max_latency", get description() { return tr("eval-script.answers_in_time"); }, python: (p) => `evaluation.MaxLatency(seconds=${Number(p.seconds)})` },
  { id: "correctness", group: "judge", label: "Correctness", get description() { return tr("eval-script.an_llm_judges_the_answer_vs"); }, python: () => "evaluation.judges.Correctness(client=judge)" },
  { id: "relevance", group: "judge", label: "relevance", get description() { return tr("eval-script.answers_the_question"); }, python: () => "evaluation.judges.Relevance(client=judge)" },
  {
    id: "criterion",
    group: "judge",
    get label() { return tr("eval-script.your_own_criterion"); },
    get description() { return tr("eval-script.yes_no_or_1_to_5"); },
    python: (p) => `evaluation.judges.Criteria(name=${py(p.criterionName)}, criteria=${py(p.criterionText.trim())}, client=judge${p.criterionScale ? ", scale=True" : ""})`,
  },
  { id: "similarity", group: "embeddings", label: "similarity", get description() { return tr("eval-script.close_in_meaning_to_expected"); }, python: () => "evaluation.Similarity(client=OpenAIEmbeddingClient())" },
];

/** Métricas que existen en el SDK pero no se pueden pedir aquí: el agente corre en otro proceso (se llama por HTTP). */
export const EVAL_METRICS_UNAVAILABLE = [
  { label: "Faithfulness · ContextPrecision", get reason() { return tr("eval-script.needs_the_retrieved_context_which_only"); } },
  { label: "Recall@k · MRR · HitRate", get reason() { return tr("eval-script.retrieval_is_captured_in_process_run"); } },
  { label: "ToolCalls · NoToolLoops · NoToolErrors · MaxSteps · MaxTokens", get reason() { return tr("eval-script.need_the_steps_of_the_agent"); } },
];

const BUILTIN_SCORE_NAMES = new Set<string>(["exact_match", "contains", "is_json", "regex_match", "numeric_close", "max_latency", "correctness", "relevance", "similarity"]);

export type EvalParamField = "pattern" | "tolerance" | "seconds" | "criterionName" | "criterionText";

/** Campos sin rellenar o mal rellenados de las métricas marcadas: mientras haya alguno no se descarga nada. */
export function invalidParams(ids: EvalMetricId[], params: EvalMetricParams): EvalParamField[] {
  const invalid: EvalParamField[] = [];
  const number = (value: string) => (value.trim() === "" ? NaN : Number(value));
  if (ids.includes("regex_match") && !params.pattern) invalid.push("pattern");
  if (ids.includes("numeric_close") && !(number(params.tolerance) >= 0 && Number.isFinite(number(params.tolerance)))) invalid.push("tolerance");
  if (ids.includes("max_latency") && !(number(params.seconds) > 0 && Number.isFinite(number(params.seconds)))) invalid.push("seconds");
  if (ids.includes("criterion")) {
    if (!/^[A-Za-z0-9_]+$/.test(params.criterionName) || BUILTIN_SCORE_NAMES.has(params.criterionName)) invalid.push("criterionName");
    if (!params.criterionText.trim()) invalid.push("criterionText");
  }
  return invalid;
}

export interface EvalAgentTarget {
  /** etiqueta del entorno (DEV, PRE, PRO) */
  environment: string;
  /** apiUrl del despliegue + chat_path */
  url: string;
  requestField: string;
  /** clave o ruta con puntos (`data.answer`) */
  responseField: string;
  /** `auth_method` distinto de `none`: el script lee la cabecera `Authorization` del entorno */
  needsAuth: boolean;
}

export interface EvalScriptInput {
  /** `https://host` del dashboard: el API vive bajo `/api/v1` en el mismo origen */
  origin: string;
  experimentId: string;
  serviceName: string;
  datasetId: string;
  datasetName: string;
  /** `major.minor`; null = la última en el momento de ejecutar */
  version: string | null;
  metrics: EvalMetricId[];
  params: EvalMetricParams;
  /** null = el agente no declara chat: el script deja una función para rellenar */
  agent: EvalAgentTarget | null;
}

const PLACEHOLDER_MEMTRACE_KEY = "PASTE_YOUR_MEMTRACE_API_KEY";
const PLACEHOLDER_ANTHROPIC_KEY = "PASTE_YOUR_ANTHROPIC_API_KEY";
const PLACEHOLDER_OPENAI_KEY = "PASTE_YOUR_OPENAI_API_KEY";
/** primera versión del SDK con todas las métricas que ofrece el panel */
const SDK_PACKAGE = `"memtrace-ai[eval]>=0.5"`;

export function selectedMetrics(ids: EvalMetricId[]): EvalMetric[] {
  return EVAL_METRICS.filter((m) => ids.includes(m.id));
}

export function needsJudge(ids: EvalMetricId[]): boolean {
  return selectedMetrics(ids).some((m) => m.group === "judge");
}

export function needsEmbeddings(ids: EvalMetricId[]): boolean {
  return selectedMetrics(ids).some((m) => m.group === "embeddings");
}

/** Cuántas de las métricas marcadas piden una clave de un proveedor. */
export function metricsNeedingKey(ids: EvalMetricId[]): number {
  return selectedMetrics(ids).filter((m) => m.group !== "rules").length;
}

/** Nombre del run: legible y estable (dataset + versión + entorno). */
export function runName(input: Pick<EvalScriptInput, "datasetName" | "version" | "agent">): string {
  const slug = input.datasetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "dataset";
  return [slug, input.version ?? "latest", input.agent?.environment.toLowerCase()].filter(Boolean).join("-");
}

/** Texto seguro dentro de un literal Python entre comillas dobles. */
function py(value: string): string {
  return JSON.stringify(value);
}

function agentFunction(agent: EvalAgentTarget | null): string {
  if (!agent) {
    return `def agent(*, item: evaluation.EvalItem) -> str:
    # TODO: call your agent with item.input and return its answer as text.
    raise NotImplementedError("Edit agent() in run_eval.py to call your agent")`;
  }
  const headers = agent.needsAuth ? `, headers={"Authorization": os.environ["AGENT_AUTHORIZATION"]}` : "";
  const path = agent.responseField.split(".").filter(Boolean);
  const read = path.length <= 1 ? `body[${py(agent.responseField)}]` : `reduce(lambda part, key: part[key], ${JSON.stringify(path)}, body)`;
  return `def agent(*, item: evaluation.EvalItem) -> str:
    # Contract of the agent: request field ${py(agent.requestField)}, response field ${py(agent.responseField)}
    response = httpx.post(os.environ["AGENT_URL"], json={${py(agent.requestField)}: item.input}, timeout=60.0${headers})
    response.raise_for_status()
    body = response.json()
    return ${read}`;
}

export function buildEvalScript(input: EvalScriptInput): string {
  const chosen = selectedMetrics(input.metrics);
  const judge = needsJudge(input.metrics);
  const embeddings = needsEmbeddings(input.metrics);
  const dotted = input.agent ? input.agent.responseField.split(".").filter(Boolean).length > 1 : false;
  const version = input.version ? `    dataset_version=${py(input.version)},\n` : "";
  const target = input.agent ? `${input.agent.environment}, ${input.agent.url}` : "agent to fill in";

  const imports = [
    "import os",
    ...(dotted ? ["from functools import reduce"] : []),
    "",
    ...(input.agent ? ["import httpx"] : []),
    "from dotenv import load_dotenv",
    "",
    "import memtrace",
    ...(judge ? ["from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient"] : []),
    ...(embeddings ? ["from memtrace.adapters.outbound.llm.openai_embeddings import OpenAIEmbeddingClient"] : []),
    "from memtrace import evaluation",
  ];

  const install = `pip install ${SDK_PACKAGE} ${input.agent ? "httpx " : ""}python-dotenv`;

  return `"""Offline evaluation of ${input.serviceName} on the dataset ${py(input.datasetName)} (${input.version ? `v${input.version}` : "latest version"}).

Generated by MemTrace. Target: ${target}.
    ${install}
    python run_eval.py
"""
${imports.join("\n")}

load_dotenv()
memtrace.init_tracer(service_name=os.environ["MEMTRACE_SERVICE_NAME"])
${judge ? "judge = AnthropicJudgeClient()\n" : ""}

${agentFunction(input.agent)}


result = evaluation.run_experiment(
    data=os.environ["MEMTRACE_DATASET_ID"],
${version}    task=agent,
    evaluators=[
${chosen.map((m) => `        ${m.python(input.params)},\n`).join("")}    ],
    name=${py(runName(input))},
)
memtrace.flush()

for summary in result.summary():
    print(summary)
`;
}

export function buildEvalEnv(input: EvalScriptInput): string {
  const api = `${input.origin}/api/v1/experiments/${input.experimentId}`;
  const lines = [
    "# MemTrace: dataset and results (key: Experiment > API keys)",
    `MEMTRACE_API_URL=${py(api)}`,
    `MEMTRACE_API_KEY=${py(PLACEHOLDER_MEMTRACE_KEY)}`,
    `MEMTRACE_DATASET_ID=${py(input.datasetId)}`,
    "",
    "# MemTrace: the trace of each item (latency, tokens and cost in the run)",
    `MEMTRACE_SERVICE_NAME=${py(input.serviceName)}`,
    `MEMTRACE_OTLP_PROTOCOL="http"`,
    `MEMTRACE_OTLP_ENDPOINT=${py(`${input.origin}/api/v1/ingest`)}`,
    `MEMTRACE_OTLP_HEADERS=${py(`Authorization=Bearer ${PLACEHOLDER_MEMTRACE_KEY}`)}`,
    `MEMTRACE_CAPTURE_CONTENT="true"`,
  ];
  if (input.agent) {
    lines.push("", `# Agent to evaluate (${input.agent.environment})`, `AGENT_URL=${py(input.agent.url)}`);
    if (input.agent.needsAuth) lines.push(`AGENT_AUTHORIZATION="Bearer PASTE_THE_AGENT_TOKEN"`);
  }
  if (needsJudge(input.metrics)) lines.push("", "# LLM judge", `ANTHROPIC_API_KEY=${py(PLACEHOLDER_ANTHROPIC_KEY)}`);
  if (needsEmbeddings(input.metrics)) lines.push("", "# Embeddings (similarity)", `OPENAI_API_KEY=${py(PLACEHOLDER_OPENAI_KEY)}`);
  return `${lines.join("\n")}\n`;
}

export function buildEvalInstall(input: Pick<EvalScriptInput, "agent">): string {
  return `python -m venv .venv && source .venv/bin/activate
pip install ${SDK_PACKAGE} ${input.agent ? "httpx " : ""}python-dotenv

# 1. Put your keys in .env (the PASTE_YOUR_... values)
# 2. Run it
python run_eval.py
`;
}

/** Variables del `.env` que el usuario todavía tiene que rellenar: se avisa de ellas en el modal. */
export function pendingSecrets(input: Pick<EvalScriptInput, "metrics" | "agent">): string[] {
  const secrets = ["MEMTRACE_API_KEY"];
  if (input.agent?.needsAuth) secrets.push("AGENT_AUTHORIZATION");
  if (needsJudge(input.metrics)) secrets.push("ANTHROPIC_API_KEY");
  if (needsEmbeddings(input.metrics)) secrets.push("OPENAI_API_KEY");
  return secrets;
}
