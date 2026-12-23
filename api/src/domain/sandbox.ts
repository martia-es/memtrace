/**
 * Un sandbox es el contenedor aislado donde un harness ejecuta el trabajo de una tarea. MemTrace no lo ve: solo conoce lo que
 * el harness reportó (`container.name`, `weldon.sandbox.event`...). El estado es, por tanto, la última señal recibida.
 */

/** Última cosa que el harness dijo del sandbox. */
export type SandboxEvent = "created" | "started" | "stopped" | "kept";

/** "Sin señal": el harness lo dejó en uso y lleva más de {@link NO_SIGNAL_MS} sin decir nada, así que no se sabe si sigue. */
export type SandboxState = "running" | "stopped" | "no_signal";

export const NO_SIGNAL_MS = 30 * 60_000;

export const SANDBOX_SORTS = ["recent", "commands", "denied"] as const;
export type SandboxSort = (typeof SANDBOX_SORTS)[number];
/** Cuántos sandboxes hay en cada estado con los filtros aplicados (salvo el de estado). */
export type SandboxCounts = Record<"all" | SandboxState, number>;

export interface SandboxSummary {
  id: string;
  harness: string | null;
  taskId: string | null;
  conversationId: string | null;
  /** primer momento en que el harness lo reportó (creación si se vio, o el primer comando) */
  firstSeenUs: number;
  lastSignalUs: number;
  lastEvent: SandboxEvent | null;
  commands: number;
  /** comandos que el harness no ejecutó porque la persona los rechazó */
  denied: number;
  /** política de red de la última orden: none | setup | all */
  network: string | null;
  image: string | null;
}

export interface SandboxItem extends SandboxSummary {
  state: SandboxState;
}

export interface SandboxActivity {
  spanId: string;
  traceId: string;
  conversationId: string | null;
  timeUs: number;
  name: string;
  event: SandboxEvent | null;
  tool: string | null;
  denied: boolean;
  failed: boolean;
  /** argumentos de la herramienta, recortados; null si el agente no capturó contenido */
  detail: string | null;
  /** lo que devolvió la herramienta, recortado; null si el agente no capturó contenido */
  result: string | null;
  durationMs: number;
  exitCode: number | null;
}

/** Estado según la última señal: un sandbox parado lo está; uno en uso sin señal reciente es "sin señal". */
export function sandboxState(lastEvent: SandboxEvent | null, lastSignalUs: number, nowMs: number): SandboxState {
  if (lastEvent === "stopped") return "stopped";
  return nowMs - lastSignalUs / 1000 > NO_SIGNAL_MS ? "no_signal" : "running";
}
