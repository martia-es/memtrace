import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

/**
 * Estado del modal de Settings. Vive en la URL (`?settings=<ámbito>[:<id>[:<sección>]]`): un enlace directo lo abre,
 * cerrar quita el parámetro y la página de debajo no se toca. Ámbitos: `org` y `exp` (con id y sección),
 * `clients` (consultora, ADR-091), `members` (todas las personas) y `tokens` (tokens de acceso de quien está conectado, ADR-110).
 */
export type SettingsTarget =
  | { scope: "org"; id: string; section?: string }
  | { scope: "exp"; id: string; section?: string }
  | { scope: "clients" }
  | { scope: "members" }
  | { scope: "tokens" };

export const SETTINGS_PARAM = "settings";

export function formatSettingsTarget(target: SettingsTarget): string {
  if (target.scope === "clients" || target.scope === "members" || target.scope === "tokens") return target.scope;
  return target.section ? `${target.scope}:${target.id}:${target.section}` : `${target.scope}:${target.id}`;
}

export function parseSettingsTarget(value: unknown): SettingsTarget | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" || !raw) return null;
  if (raw === "clients" || raw === "members" || raw === "tokens") return { scope: raw };
  const [scope, id, section] = raw.split(":");
  if ((scope !== "org" && scope !== "exp") || !id) return null;
  return section ? { scope, id, section } : { scope, id };
}

/** Destino de un enlace (`<router-link :to>`) que abre el modal sobre la página actual, conservando su query. */
export function settingsLocation(query: Record<string, unknown>, target: SettingsTarget) {
  return { query: { ...query, [SETTINGS_PARAM]: formatSettingsTarget(target) } };
}

/** `true` si el modal se abrió con un push dentro de la app: cerrar vuelve atrás en vez de dejar una entrada que lo reabre. */
let openedByPush = false;

export function useSettingsModal() {
  const route = useRoute();
  const router = useRouter();
  const target = computed(() => parseSettingsTarget(route.query[SETTINGS_PARAM]));
  // si el parámetro desaparece por otro camino (un enlace del menú, el botón atrás) ya no hay nada que deshacer
  watch(target, (value) => {
    if (!value) openedByPush = false;
  });

  /** Abre el modal desde la app: una entrada nueva en el historial. */
  function open(next: SettingsTarget) {
    openedByPush = true;
    return router.push({ query: { ...route.query, [SETTINGS_PARAM]: formatSettingsTarget(next) } });
  }
  /** Cambia de ámbito o de sección con el modal ya abierto: sustituye la entrada, no apila. */
  function select(next: SettingsTarget) {
    return router.replace({ query: { ...route.query, [SETTINGS_PARAM]: formatSettingsTarget(next) } });
  }
  function close() {
    if (openedByPush) {
      openedByPush = false;
      router.back();
      return;
    }
    const { [SETTINGS_PARAM]: _settings, ...query } = route.query;
    void router.replace({ query });
  }

  return { target, open, select, close };
}
