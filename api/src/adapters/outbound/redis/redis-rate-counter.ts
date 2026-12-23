import Redis from "ioredis";
import type { RateCounter } from "@/application/ports/rate-counter";

/**
 * Contador compartido entre réplicas (ADR-092). Si Redis no responde en unos milisegundos se cuenta en `fallback`
 * (por réplica): la API sigue funcionando y sigue limitada.
 */
export class RedisRateCounter implements RateCounter {
  private readonly redis: Redis;

  constructor(url: string, private readonly fallback: RateCounter, private readonly onError: () => void = () => {}, private readonly now: () => number = Date.now) {
    this.redis = new Redis(url, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: 250,
      connectTimeout: 1000,
      retryStrategy: (times) => Math.min(times * 200, 5000),
    });
    this.redis.on("error", () => this.onError());
  }

  async increment(key: string, windowMs: number): Promise<number> {
    const name = this.name(key, windowMs);
    try {
      const results = await this.redis.multi().incr(name).pexpire(name, windowMs * 2).exec();
      const [error, count] = results?.[0] ?? [new Error("empty reply"), 0];
      if (error) throw error;
      return Number(count);
    } catch {
      this.onError();
      return this.fallback.increment(key, windowMs);
    }
  }

  async current(key: string, windowMs: number): Promise<number> {
    try {
      return Number((await this.redis.get(this.name(key, windowMs))) ?? 0);
    } catch {
      this.onError();
      return this.fallback.current(key, windowMs);
    }
  }

  async close(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }

  private name(key: string, windowMs: number): string {
    return `mt:rl:${key}:${Math.floor(this.now() / windowMs)}`;
  }
}
