/** Actualización en vivo (ADR-109): la API avisa por SSE cuando hay datos nuevos; no se elige intervalo. */
export type LiveMode = "live" | "paused";
/** `open`: el SSE está conectado. `slow`: no lo está y la página consulta cada `FALLBACK_POLL_SECONDS`. */
export type LiveConnection = "connecting" | "open" | "slow";

export const DEFAULT_LIVE_MODE: LiveMode = "live";
/** Respaldo cuando el SSE está bloqueado o caído. */
export const FALLBACK_POLL_SECONDS = 30;
/** Como mucho una recarga cada tanto por pantalla, lleguen los avisos que lleguen (KPIs y gráficas). */
export const LIVE_MIN_INTERVAL_MS = 5000;

export function isLiveMode(value: unknown): value is LiveMode {
  return value === "live" || value === "paused";
}
