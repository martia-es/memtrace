import { createHash } from "node:crypto";
import type { QueryCache } from "./ports/query-cache";
import type { TenantScope } from "@/domain/tenant";

const HOUR_MS = 3_600_000;
/** Un rango cuyo final está a menos de esto de «ahora» es un rango en vivo («última hora», «24 h»…). */
const LIVE_EDGE_MS = 120_000;

/** TTL según el rango (ADR-109): los rangos cortos cambian deprisa; los largos se apoyan en totales por hora ya cerrados. */
export function ttlSecondsFor(rangeMs: number): number {
  if (rangeMs <= HOUR_MS) return 5;
  if (rangeMs <= 24 * HOUR_MS) return 15;
  return 60;
}

export type CacheEvent = "hit" | "miss" | "joined";

/**
 * Caché de lectura con dos protecciones para que 100 personas mirando lo mismo no lancen 100 consultas:
 * 1. un resultado compartido (Redis) por experimento + consulta + rango + versión;
 * 2. *single-flight*: si esta copia ya calcula esa misma consulta, la segunda petición espera su resultado.
 */
export class ReadCache {
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly store: QueryCache,
    private readonly now: () => number = Date.now,
    private readonly onEvent: (event: CacheEvent, name: string) => void = () => {},
  ) {}

  /**
   * Rango de la consulta. Los rangos en vivo se redondean hacia atrás a la ventana del TTL, para que todas las
   * personas que miran «última hora» pidan exactamente el mismo rango y compartan clave. Los rangos pasados
   * (personalizados) no se tocan.
   */
  snap(range: { fromMs: number; toMs: number }): { fromMs: number; toMs: number } {
    if (this.now() - range.toMs > LIVE_EDGE_MS) return range;
    const step = ttlSecondsFor(range.toMs - range.fromMs) * 1000;
    const toMs = Math.floor(range.toMs / step) * step;
    return { fromMs: range.fromMs - (range.toMs - toMs), toMs };
  }

  async run<T>(scope: TenantScope, name: string, params: unknown, ttlSeconds: number, compute: () => Promise<T>): Promise<T> {
    const version = await this.store.version(scope.experimentId);
    const digest = createHash("sha1").update(JSON.stringify(params)).digest("hex").slice(0, 24);
    const key = `mt:q:${scope.experimentId}:${scope.serviceName}:v${version}:${name}:${digest}`;

    const cached = await this.store.get(key);
    if (cached !== undefined) {
      this.onEvent("hit", name);
      return cached as T;
    }
    const pending = this.inFlight.get(key);
    if (pending) {
      this.onEvent("joined", name);
      return pending as Promise<T>;
    }
    this.onEvent("miss", name);
    const work = compute()
      .then(async (value) => {
        await this.store.set(key, value, ttlSeconds);
        return value;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, work);
    return work;
  }
}
