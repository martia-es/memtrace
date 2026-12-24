/** Recorrido de bienvenida: qué paradas hay según lo que la persona puede ver. */
export const TOUR_STOPS = ["connect", "overview", "conversations", "sandboxes", "analytics", "monitoring", "security", "review", "prompts", "evaluations", "assistants"] as const;
export type TourStopId = (typeof TOUR_STOPS)[number];

export interface TourStep {
  id: TourStopId;
  /** data-testid de la entrada del menú que se resalta */
  anchor: string;
}

const isStop = (id: string): id is TourStopId => (TOUR_STOPS as readonly string[]).includes(id);

/** Una parada por entrada visible del menú; con `needsConnect` se empieza por conectar el agente. */
export function buildTourSteps(input: { navIds: readonly string[]; assistants: boolean; needsConnect: boolean }): TourStep[] {
  const ids: string[] = [...input.navIds, ...(input.assistants ? ["assistants"] : [])];
  const steps = ids.filter(isStop).map((id) => ({ id, anchor: `nav-${id}` }));
  return input.needsConnect ? [{ id: "connect", anchor: "nav-conversations" }, ...steps] : steps;
}

/** Marca de «ya visto»: por usuario y navegador. */
export const tourSeenKey = (email: string) => `memtrace:tourSeen:${email}`;
