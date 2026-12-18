import { onScopeDispose, ref, watch } from "vue";
import { DEFAULT_LIVE_MODE, FALLBACK_POLL_SECONDS, LIVE_MIN_INTERVAL_MS, isLiveMode, type LiveConnection, type LiveMode } from "@/domain/refresh";

const STORAGE_KEY = "memtrace.live";
const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

function load(): LiveMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return isLiveMode(raw) ? raw : DEFAULT_LIVE_MODE;
  } catch {
    return DEFAULT_LIVE_MODE;
  }
}

/** Compartido entre páginas y persistido: la persona elige Live o Paused una vez. */
const mode = ref<LiveMode>(load());
const connection = ref<LiveConnection>("connecting");
/** Última carga correcta de cualquier página: lo pinta el "Updated …" del topbar. */
const updatedAt = ref<number | null>(null);
/** "Refresh now" del topbar: cada página con refresco en vivo se suscribe y recarga. */
const refreshSignal = ref(0);
/** Sube con cada aviso de datos nuevos que llega por SSE. */
const noticeSignal = ref(0);
export const requestRefresh = () => refreshSignal.value++;
export { updatedAt as liveUpdatedAt, mode as liveMode, connection as liveConnection };

export function setLiveMode(value: LiveMode) {
  mode.value = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* storage unavailable: only persistence is lost */
  }
}

let source: EventSource | null = null;
let experimentId: string | null = null;

function disconnect() {
  source?.close();
  source = null;
}

function connect() {
  disconnect();
  if (mode.value !== "live") return;
  if (!experimentId || typeof EventSource === "undefined") {
    connection.value = "slow";
    return;
  }
  connection.value = "connecting";
  // mismo origen: la cookie de sesión viaja sola
  const es = new EventSource(`${API_BASE}/experiments/${encodeURIComponent(experimentId)}/live`);
  es.onopen = () => (connection.value = "open");
  es.onmessage = () => noticeSignal.value++;
  // el navegador reintenta solo; mientras tanto la página consulta despacio
  es.onerror = () => (connection.value = "slow");
  source = es;
}

/** Lo llama el layout con el experimento abierto: una sola conexión SSE por pestaña, compartida por todas las páginas. */
export function setLiveExperiment(id: string | null) {
  if (id === experimentId) return;
  experimentId = id;
  connect();
}

watch(mode, connect);

export interface LiveRefreshOptions {
  /** false => don't refresh now (e.g., details only need it while the trace is incomplete) */
  active?: () => boolean;
  /** true => hay una petición en curso: se salta el tick para no apilar peticiones */
  isBusy?: () => boolean;
  /** Mínimo entre dos recargas provocadas por avisos (por defecto 5 s). */
  minIntervalMs?: number;
}

/**
 * Llama a `callback` cuando la API avisa de datos nuevos (SSE) y, si el SSE no está conectado, cada 30 s. En Paused no
 * recarga sola. Se calla con la pestaña oculta y, al volver a verla, refresca de inmediato para no enseñar datos viejos.
 */
export function useLiveRefresh(callback: () => unknown, options: LiveRefreshOptions = {}) {
  const minIntervalMs = options.minIntervalMs ?? LIVE_MIN_INTERVAL_MS;
  let poll: ReturnType<typeof setInterval> | null = null;
  let pending: ReturnType<typeof setTimeout> | null = null;
  let lastRunMs = 0;

  const run = () => {
    if (document.visibilityState !== "visible") return;
    if (options.active && !options.active()) return;
    if (options.isBusy?.()) {
      schedule(1000); // hay una petición en curso: se reintenta enseguida en vez de perder el aviso
      return;
    }
    lastRunMs = Date.now();
    void callback();
  };
  const schedule = (delayMs: number) => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      run();
    }, delayMs);
  };
  const onNotice = () => {
    if (mode.value !== "live") return;
    const wait = lastRunMs + minIntervalMs - Date.now();
    if (wait <= 0) run();
    else schedule(wait);
  };
  const stopPolling = () => {
    if (poll) clearInterval(poll);
    poll = null;
  };
  const syncPolling = () => {
    stopPolling();
    if (mode.value === "live" && connection.value !== "open") poll = setInterval(run, FALLBACK_POLL_SECONDS * 1000);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible" && mode.value === "live") run();
  };

  watch([mode, connection], syncPolling, { immediate: true });
  watch(noticeSignal, onNotice);
  watch(refreshSignal, () => void callback());
  document.addEventListener("visibilitychange", onVisible);
  onScopeDispose(() => {
    stopPolling();
    if (pending) clearTimeout(pending);
    document.removeEventListener("visibilitychange", onVisible);
  });

  return { mode, connection, updatedAt, touch: () => (updatedAt.value = Date.now()) };
}
