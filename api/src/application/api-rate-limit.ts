import type { RateCounter } from "@/application/ports/rate-counter";

/** Topes por minuto de la API de consulta (ADR-092). */
export interface ApiRateLimits {
  /** persona (sesión) o API key de agente */
  caller: number;
  /** suma de la gente y las claves de una organización */
  organization: number;
  /** exportar, chat con el agente y playground, por persona */
  expensive: number;
  /** rutas sin sesión, por IP */
  anonymous: number;
}

export type RateLimitKind = keyof ApiRateLimits;

export const DEFAULT_API_RATE_LIMITS: ApiRateLimits = { caller: 600, organization: 3000, expensive: 20, anonymous: 60 };

const ENV: Record<RateLimitKind, string> = {
  caller: "API_RATE_LIMIT_PER_MINUTE",
  organization: "API_ORG_RATE_LIMIT_PER_MINUTE",
  expensive: "API_EXPENSIVE_RATE_LIMIT_PER_MINUTE",
  anonymous: "API_ANONYMOUS_RATE_LIMIT_PER_MINUTE",
};

/** Un valor ausente o no válido deja el de por defecto. */
export function apiRateLimitsFromEnv(env: Record<string, string | undefined>): ApiRateLimits {
  const read = (kind: RateLimitKind) => {
    const value = Number(env[ENV[kind]]);
    return Number.isInteger(value) && value >= 1 ? value : DEFAULT_API_RATE_LIMITS[kind];
  };
  return { caller: read("caller"), organization: read("organization"), expensive: read("expensive"), anonymous: read("anonymous") };
}

const WINDOW_MS = 60_000;

export class ApiRateLimit {
  constructor(
    private readonly counter: RateCounter,
    private readonly limits: ApiRateLimits,
    private readonly now: () => number = Date.now,
  ) {}

  /** Cuenta una petición. `null` si cabe; si no, los segundos hasta que empieza la ventana siguiente. */
  async hit(kind: RateLimitKind, key: string): Promise<number | null> {
    const count = await this.counter.increment(`${kind}:${key}`, WINDOW_MS);
    return count <= this.limits[kind] ? null : this.retryAfter();
  }

  /** Mira sin contar: para cortar antes de comprobar una credencial a quien ya ha fallado demasiadas veces. */
  async blocked(kind: RateLimitKind, key: string): Promise<number | null> {
    const count = await this.counter.current(`${kind}:${key}`, WINDOW_MS);
    return count < this.limits[kind] ? null : this.retryAfter();
  }

  private retryAfter(): number {
    return Math.max(Math.ceil((WINDOW_MS - (this.now() % WINDOW_MS)) / 1000), 1);
  }
}
