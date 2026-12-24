import type { AssistantCardDto, DeploymentSummaryDto, PromptUsageDto, SpanNodeDto } from "@contract";
import { traceThread } from "./trace-thread";
import { tr } from "./translate";

/**
 * Lo que el playground (ADR-071) necesita decidir antes de ejecutar: dónde puede probarse una versión y qué mensaje
 * reejecutar de una traza. Reglas puras de presentación.
 */

export interface PlaygroundTarget {
  deployment: DeploymentSummaryDto;
  label: string;
}

/** Un entorno del agente en el selector: se ve siempre, pero no se puede elegir si no admite pruebas. */
export interface PlaygroundChoice {
  deployment: DeploymentSummaryDto;
  label: string;
  disabledReason: string | null;
}

export function playgroundChoices(card: Pick<AssistantCardDto, "deployments">): PlaygroundChoice[] {
  const sorted = [...card.deployments].sort((a, b) => a.environment.position - b.environment.position);
  return sorted.map((deployment) => {
    const { label, isProduction } = deployment.environment;
    const repeated = sorted.filter((d) => d.environment.label === label).length > 1;
    const disabledReason = isProduction
      ? tr("prompt-playground.tests_never_run_in_production")
      : deployment.authMethod === "none" ? null : tr("prompt-playground.it_needs_credentials");
    return { deployment, label: repeated ? `${label} · ${deployment.apiUrl}` : label, disabledReason };
  });
}

export interface PlaygroundTargets {
  /** despliegues donde se puede probar: no son de producción y no piden credenciales */
  usable: PlaygroundTarget[];
  /** por qué no hay ninguno, en una frase; null si hay alguno */
  unavailable: string | null;
}

export function playgroundTargets(card: Pick<AssistantCardDto, "chat" | "deployments">): PlaygroundTargets {
  if (!card.chat) return { usable: [], unavailable: tr("prompt-playground.this_agent_has_no_chat_endpoint") };
  const usable = [...card.deployments]
    .filter((d) => !d.environment.isProduction && d.authMethod === "none")
    .sort((a, b) => a.environment.position - b.environment.position)
    .map((deployment) => ({ deployment, label: `${deployment.environment.label} · ${deployment.apiUrl}` }));
  if (usable.length > 0) return { usable, unavailable: null };
  const nonProduction = card.deployments.filter((d) => !d.environment.isProduction);
  return {
    usable,
    unavailable:
      nonProduction.length === 0
        ? tr("prompt-playground.the_playground_never_runs_against_produc")
        : tr("prompt-playground.the_agent_s_non_production_environments"),
  };
}

/** ¿Algún agente ha informado de leer este prompt en el entorno? Sin eso, lo normal es que el agente ignore el override. */
export function agentReadsPrompt(usage: PromptUsageDto[], environmentKey: string): boolean {
  return usage.some((u) => u.active && u.environment === environmentKey);
}

export interface ReplayInput {
  /** el mensaje de la persona en esa traza; null si no hay (¿sin captura de contenido?) */
  message: string | null;
  /** lo que contestó el agente entonces */
  answer: string | null;
}

/** El mensaje que se reejecuta y la respuesta original de una traza: el último mensaje de usuario y la última respuesta con texto. */
export function replayInputOf(roots: SpanNodeDto[]): ReplayInput {
  const blocks = traceThread(roots).filter((b) => b.text.trim() !== "");
  const lastOf = (role: string) => [...blocks].reverse().find((b) => b.role === role)?.text.trim() ?? null;
  return { message: lastOf("user"), answer: lastOf("assistant") };
}

const NAME = "memtrace.prompt.name";
const VERSION = "memtrace.prompt.version";

/** Los prompts del registro que usó una traza (marcados por el SDK, ADR-068), sin repetir. Vacío si no usa el registro. */
export function promptsUsedBy(roots: SpanNodeDto[]): Array<{ name: string; version: number }> {
  const found = new Map<string, number>();
  const visit = (node: SpanNodeDto) => {
    const name = node.attributes?.[NAME];
    const version = Number(node.attributes?.[VERSION]);
    if (name && Number.isInteger(version) && version > 0) found.set(name, version);
    for (const child of node.children ?? []) visit(child);
  };
  roots.forEach(visit);
  return [...found].map(([name, version]) => ({ name, version }));
}
