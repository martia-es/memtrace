import type { RepoConfig } from "@/domain/assistant-registry";
import type { CheckPayload } from "@/domain/pr-gate";

/**
 * Puerto hacia el CI/CD del repositorio del agente (ADR-064). MemTrace solo lo dispara: construir y desplegar es cosa
 * del workflow del equipo. Un adaptador por proveedor (GitHub primero).
 */
export interface CiDispatcher {
  /** SHA completo al que apunta hoy una rama o tag. Lanza `CiUnavailableError` / `AssistantUpstreamError`. */
  resolveRef(repo: CiRepo, ref: string): Promise<string>;
  /** Lanza el workflow del repo con el commit exacto, el entorno y el id del despliegue (para enlazar su resultado). */
  dispatch(repo: CiRepo, input: DispatchInput): Promise<DispatchResult>;
  /** Publica el estado de un commit como check run (gate de evaluación en el PR, ADR-064 fase 3). Cada llamada añade uno; GitHub muestra el último. */
  publishCheck(repo: CiRepo, check: CheckPayload): Promise<void>;
}

/** El repo y el agente al que pertenece: GitLab busca el token por agente. */
export type CiRepo = RepoConfig & { experimentId: string };

export interface DispatchResult {
  runUrl: string | null;
  /** id de la ejecución en el proveedor, si lo devuelve (GitHub no lo hace) */
  runId?: string | null;
}

export interface DispatchInput {
  /** rama o tag donde vive el workflow */
  ref: string;
  sha: string;
  environment: string;
  /** marca que el workflow pone en su `run-name` (`deploy:<uuid>`) */
  marker: string;
}
