/**
 * Catálogo de herramientas del MCP (ADR-110): cada una es una lectura (GET) de la API existente. El MCP no consulta ningún
 * almacén; ejecuta la propia ruta con la persona del token, así hereda su permiso, el aislamiento por experimento y la
 * auditoría. Solo hay GET aquí: es lo que hace que el MCP sea de solo lectura.
 */
export type RouteHandler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
export interface RouteModule {
  GET: RouteHandler;
}

export interface McpTool {
  name: string;
  description: string;
  /** Plantilla de la ruta bajo `/api/v1`, con `{param}` para los ids. */
  path: string;
  /** Carga la ruta (perezoso: no se cargan las 20 rutas por cada petición). */
  load: () => Promise<RouteModule>;
}

const QUERY_HINT = " Optional `query`: URL query parameters of the endpoint (e.g. from/to as ISO dates, limit, cursor).";
const load = (module: Promise<unknown>) => module as Promise<RouteModule>;
const EXP = "/experiments/{experimentId}";

export const MCP_TOOLS: McpTool[] = [
  {
    name: "list_experiments",
    description: "List the experiments (agents) the user can access, with their ids. Start here: every other tool needs an experimentId.",
    path: "/experiments",
    load: () => load(import("@/app/api/v1/experiments/route")),
  },
  {
    name: "get_overview",
    description: `Key numbers of an experiment: traces, errors, latency, tokens and cost over a time range.${QUERY_HINT}`,
    path: `${EXP}/metrics/overview`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/metrics/overview/route")),
  },
  {
    name: "list_traces",
    description: `List traces of an experiment, newest first. query filters: status (ok|error), hasErrors, minDurationMs, text, conversationId, promptName, promptVersion, from, to, limit, cursor.`,
    path: `${EXP}/traces`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/traces/route")),
  },
  {
    name: "get_trace",
    description: "One trace with all its spans (inputs, outputs, tool calls, errors). Opening it is recorded in the audit log.",
    path: `${EXP}/traces/{traceId}`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/traces/[traceId]/route")),
  },
  {
    name: "get_trace_annotations",
    description: "Human annotations (labels, comments) on a trace.",
    path: `${EXP}/traces/{traceId}/annotations`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/traces/[traceId]/annotations/route")),
  },
  {
    name: "list_conversations",
    description: `List conversations of an experiment (a conversation groups the traces of one chat).${QUERY_HINT}`,
    path: `${EXP}/conversations`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/conversations/route")),
  },
  {
    name: "get_conversation",
    description: "One conversation with its turns. Opening it is recorded in the audit log.",
    path: `${EXP}/conversations/{conversationId}`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/conversations/[conversationId]/route")),
  },
  {
    name: "get_conversation_transcript",
    description: "The readable transcript (user and assistant messages) of a conversation.",
    path: `${EXP}/conversations/{conversationId}/transcript`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/conversations/[conversationId]/transcript/route")),
  },
  {
    name: "list_prompts",
    description: `List the prompts of the experiment's registry with their versions and tags.${QUERY_HINT}`,
    path: `${EXP}/prompts`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/prompts/route")),
  },
  {
    name: "resolve_prompt",
    description: "Resolve a prompt by name to the version a tag or number points to. query: name, and tag or version.",
    path: `${EXP}/prompts/resolve`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/prompts/resolve/route")),
  },
  {
    name: "get_prompt",
    description: "One prompt with all its versions, tags and the history of tag moves. promptId is the prompt's id from list_prompts.",
    path: "/prompts/{promptId}",
    load: () => load(import("@/app/api/v1/prompts/[promptId]/route")),
  },
  {
    name: "get_prompt_version",
    description: "One version of a prompt with its full text. ref is a version number or a tag name (e.g. production).",
    path: "/prompts/{promptId}/versions/{ref}",
    load: () => load(import("@/app/api/v1/prompts/[promptId]/versions/[ref]/route")),
  },
  {
    name: "list_organization_prompts",
    description: "The prompts of a whole organization (the shared registry). organizationId comes from list_experiments.",
    path: "/organizations/{organizationId}/prompts",
    load: () => load(import("@/app/api/v1/organizations/[organizationId]/prompts/route")),
  },
  {
    name: "get_prompt_failures",
    description: "Recent failing cases of a prompt (errors, low scores, negative labels, thumbs down). promptId is the prompt's id from list_prompts.",
    path: `${EXP}/prompts/{promptId}/failures`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/prompts/[promptId]/failures/route")),
  },
  {
    name: "get_prompt_evidence",
    description: "Evidence for or against a prompt version (evaluation results and feedback). promptId is the prompt's id from list_prompts.",
    path: `${EXP}/prompts/{promptId}/evidence`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/prompts/[promptId]/evidence/route")),
  },
  {
    name: "list_datasets",
    description: `List the datasets of an experiment.${QUERY_HINT}`,
    path: `${EXP}/datasets`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/datasets/route")),
  },
  {
    name: "get_dataset",
    description: "One dataset with its description and counts.",
    path: `${EXP}/datasets/{datasetId}`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/datasets/[datasetId]/route")),
  },
  {
    name: "list_dataset_items",
    description: `Items (test cases) of a dataset.${QUERY_HINT}`,
    path: `${EXP}/datasets/{datasetId}/items`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/datasets/[datasetId]/items/route")),
  },
  {
    name: "list_dataset_runs",
    description: `Evaluation runs of a dataset, newest first.${QUERY_HINT}`,
    path: `${EXP}/datasets/{datasetId}/runs`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/datasets/[datasetId]/runs/route")),
  },
  {
    name: "get_dataset_run",
    description: "One evaluation run of a dataset: scores per evaluator and per item.",
    path: `${EXP}/datasets/{datasetId}/runs/{runId}`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/datasets/[datasetId]/runs/[runId]/route")),
  },
  {
    name: "list_runs",
    description: `Evaluation runs of the experiment across datasets, with their pass rates.${QUERY_HINT}`,
    path: `${EXP}/runs`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/runs/route")),
  },
  {
    name: "list_alerts",
    description: "Alert rules of an experiment and their state.",
    path: `${EXP}/alerts`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/alerts/route")),
  },
  {
    name: "list_incidents",
    description: "Serious incidents (EU AI Act art. 73) of the agents you can see in an organization, with severity, status and notification deadline (dueAt).",
    path: "/organizations/{organizationId}/incidents",
    load: () => load(import("@/app/api/v1/organizations/[organizationId]/incidents/route")),
  },
  {
    name: "get_incident",
    description: "One serious incident with its description, evidence and history. incidentId comes from list_incidents.",
    path: "/organizations/{organizationId}/incidents/{incidentId}",
    load: () => load(import("@/app/api/v1/organizations/[organizationId]/incidents/[incidentId]/route")),
  },
  {
    name: "get_assistant",
    description: "The assistant (agent) card of an experiment: owner, environments, health and connections.",
    path: `${EXP}/assistant`,
    load: () => load(import("@/app/api/v1/experiments/[experimentId]/assistant/route")),
  },
  {
    name: "list_assistants",
    description: "The assistants of an organization (the catalog of agents). organizationId comes from list_experiments.",
    path: "/organizations/{organizationId}/assistants",
    load: () => load(import("@/app/api/v1/organizations/[organizationId]/assistants/route")),
  },
];

/** Los `{param}` de la plantilla, en orden. */
export function pathParams(tool: McpTool): string[] {
  return [...tool.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
}
