import type { RouteLocationRaw, RouteRecordName } from "vue-router";

/** Páginas de detalle: su entidad no existe en otro experimento, así que se va a su lista. */
const PARENT_LIST: Record<string, string> = {
  prompt: "prompts",
  dataset: "datasets",
  "dataset-run": "runs",
  "overview-report": "overview-reports",
  "annotation-queue": "annotation-queues",
  "annotation-queue-review": "annotation-queues",
  "trends-compare": "trends",
};

/**
 * Destino al elegir otro experimento (T-20261223-experiment-switch).
 * `null`: la página no depende del experimento y no hay que navegar.
 */
export function experimentSwitchTarget(
  route: { name?: RouteRecordName | null; params: Record<string, unknown> },
  experimentId: string,
  { query, canSeeSecurity }: { query: Record<string, string>; canSeeSecurity: boolean },
): RouteLocationRaw | null {
  if (!route.params.experimentId || typeof route.name !== "string") return null;
  const page = PARENT_LIST[route.name] ?? route.name;
  const name = page === "security" && !canSeeSecurity ? "overview" : page;
  return { name, params: { experimentId }, query };
}
