import type { QueryCache } from "@/application/ports/query-cache";

/** Caché en memoria de una sola copia: para desarrollo sin Redis y para los tests. Con varias copias no se comparte. */
export class InMemoryQueryCache implements QueryCache {
  private readonly values = new Map<string, { value: unknown; expiresAtMs: number }>();
  private readonly versions = new Map<string, number>();

  constructor(private readonly now: () => number = Date.now) {}

  async get(key: string): Promise<unknown | undefined> {
    const entry = this.values.get(key);
    if (!entry) return undefined;
    if (entry.expiresAtMs <= this.now()) {
      this.values.delete(key);
      return undefined;
    }
    // misma forma que tras pasar por Redis (JSON)
    return JSON.parse(JSON.stringify(entry.value)) as unknown;
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.values.set(key, { value: JSON.parse(JSON.stringify(value)) as unknown, expiresAtMs: this.now() + ttlSeconds * 1000 });
  }

  async version(experimentId: string): Promise<number> {
    return this.versions.get(experimentId) ?? 0;
  }

  async bump(experimentId: string): Promise<void> {
    this.versions.set(experimentId, (this.versions.get(experimentId) ?? 0) + 1);
  }
}
