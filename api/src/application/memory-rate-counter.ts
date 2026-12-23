import type { RateCounter } from "@/application/ports/rate-counter";

/** Contador de esta réplica: desarrollo, tests y respaldo cuando Redis no responde. */
export class MemoryRateCounter implements RateCounter {
  private readonly windows = new Map<string, { window: number; count: number }>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 50_000,
  ) {}

  async increment(key: string, windowMs: number): Promise<number> {
    const window = Math.floor(this.now() / windowMs);
    const found = this.windows.get(key);
    if (found?.window === window) return ++found.count;
    // sin crecer sin límite ante un ataque con claves distintas: se descarta la más antigua
    if (!found && this.windows.size >= this.maxKeys) this.windows.delete(this.windows.keys().next().value as string);
    this.windows.set(key, { window, count: 1 });
    return 1;
  }

  async current(key: string, windowMs: number): Promise<number> {
    const found = this.windows.get(key);
    return found?.window === Math.floor(this.now() / windowMs) ? found.count : 0;
  }
}
