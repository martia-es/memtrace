import Redis from "ioredis";
import type { QueryCache } from "@/application/ports/query-cache";

const VERSION_KEY = (experimentId: string) => `mt:ver:${experimentId}`;

/**
 * Caché compartida en Redis (ADR-109). Falla en abierto: si Redis no responde en unos milisegundos, la API calcula
 * contra ClickHouse como si no hubiera caché y cuenta el fallo.
 */
export class RedisQueryCache implements QueryCache {
  private readonly redis: Redis;

  constructor(url: string, private readonly onError: (operation: string) => void = () => {}) {
    this.redis = new Redis(url, {
      // sin cola offline ni reintentos largos: una caché caída no puede retener las peticiones
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: 250,
      connectTimeout: 1000,
      retryStrategy: (times) => Math.min(times * 200, 5000),
      lazyConnect: false,
    });
    this.redis.on("error", () => this.onError("connection"));
  }

  async get(key: string): Promise<unknown | undefined> {
    try {
      const raw = await this.redis.get(key);
      return raw === null ? undefined : (JSON.parse(raw) as unknown);
    } catch {
      this.onError("get");
      return undefined;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
    } catch {
      this.onError("set");
    }
  }

  async version(experimentId: string): Promise<number> {
    try {
      return Number((await this.redis.get(VERSION_KEY(experimentId))) ?? 0);
    } catch {
      this.onError("version");
      return 0;
    }
  }

  async bump(experimentId: string): Promise<void> {
    try {
      await this.redis.incr(VERSION_KEY(experimentId));
    } catch {
      this.onError("bump");
    }
  }

  async close(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
