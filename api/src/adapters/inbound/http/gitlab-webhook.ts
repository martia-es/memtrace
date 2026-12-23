export interface PipelineEvent {
  id: string;
  status: string;
  htmlUrl: string | null;
}

/** Extrae lo que importa de un «Pipeline Hook» de GitLab; null si el cuerpo no tiene esa forma. */
export function parsePipelineEvent(body: unknown): PipelineEvent | null {
  const event = body as { object_attributes?: { id?: unknown; status?: unknown }; project?: { web_url?: unknown } } | null;
  const id = event?.object_attributes?.id;
  const status = event?.object_attributes?.status;
  if (typeof id !== "number" || typeof status !== "string") return null;
  const web = event?.project?.web_url;
  return { id: String(id), status, htmlUrl: typeof web === "string" && web.startsWith("https://gitlab.com/") ? `${web}/-/pipelines/${id}` : null };
}
