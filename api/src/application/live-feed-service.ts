import type { TenantScope } from "@/domain/tenant";

/** Lo único que el feed necesita saber del almacén: cuándo llegó el último span (ADR-109). */
export interface ActivityProbe {
  latestSpanMs(scope: TenantScope, sinceMs: number): Promise<number | null>;
}

type Listener = (atMs: number) => void;
interface Feed {
  scope: TenantScope;
  listeners: Set<Listener>;
  timer: ReturnType<typeof setInterval>;
  lastSeenMs: number | null | undefined;
  checking: boolean;
}

const WINDOW_MS = 3_600_000;

/**
 * Avisa de que hay datos nuevos en un experimento. Una sola consulta ligera cada `pollMs` por experimento con alguien
 * conectado, sirva a una persona o a cien. No envía datos: el dashboard recarga lo que ya pide. Cuando detecta datos
 * nuevos, además sube la versión del experimento para que la caché compartida deje de servir lo anterior.
 */
export class LiveFeedService {
  private readonly feeds = new Map<string, Feed>();

  constructor(
    private readonly probe: ActivityProbe,
    private readonly onNewData: (experimentId: string) => Promise<void> = async () => {},
    private readonly pollMs = 2000,
    private readonly now: () => number = Date.now,
    /** Conexiones abiertas como mucho por copia de la API. */
    readonly maxListeners = 500,
  ) {}

  get listenerCount(): number {
    let total = 0;
    for (const feed of this.feeds.values()) total += feed.listeners.size;
    return total;
  }

  /** Empieza a avisar a `listener`; devuelve la función que lo da de baja. */
  subscribe(scope: TenantScope, listener: Listener): () => void {
    const key = `${scope.experimentId}:${scope.serviceName}`;
    let feed = this.feeds.get(key);
    if (!feed) {
      const created: Feed = { scope, listeners: new Set(), lastSeenMs: undefined, checking: false, timer: setInterval(() => void this.tick(created), this.pollMs) };
      created.timer.unref?.();
      this.feeds.set(key, created);
      feed = created;
      void this.tick(created); // la primera lectura fija el punto de partida
    }
    feed.listeners.add(listener);
    return () => {
      feed!.listeners.delete(listener);
      if (feed!.listeners.size === 0) {
        clearInterval(feed!.timer);
        this.feeds.delete(key);
      }
    };
  }

  private async tick(feed: Feed): Promise<void> {
    if (feed.checking) return;
    feed.checking = true;
    try {
      const latest = await this.probe.latestSpanMs(feed.scope, this.now() - WINDOW_MS);
      const previous = feed.lastSeenMs;
      feed.lastSeenMs = latest;
      if (previous !== undefined && latest !== previous) {
        await this.onNewData(feed.scope.experimentId).catch(() => undefined);
        for (const listener of feed.listeners) listener(this.now());
      }
    } catch {
      /* ClickHouse no responde: el próximo intento lo reintenta; el dashboard sigue con su respaldo de 30 s */
    } finally {
      feed.checking = false;
    }
  }
}
