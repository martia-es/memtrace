import type { TenantScope } from "@/domain/tenant";

/** Lo que un agente usó en un rango (chat = llamadas al modelo). */
export interface UsageTotals {
  tokens: number;
  modelCalls: number;
  /** trazas: peticiones al agente */
  requests: number;
  costUsd: number;
  /** llamadas al modelo de la petición que más hizo */
  maxCallsPerRequest: number;
  /** primer span del rango; null si no hay ninguno */
  firstMs: number | null;
}

export interface UsageRepository {
  /** `[fromMs, toMs)` */
  getUsage(query: { scope: TenantScope; fromMs: number; toMs: number }): Promise<UsageTotals>;
}
