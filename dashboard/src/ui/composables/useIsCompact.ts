import { onBeforeUnmount, ref } from "vue";

/** Ancho por debajo del cual el dashboard pasa a vista compacta (móvil y tablet vertical). Ver docs/ui-conventions.md. */
export const COMPACT_BREAKPOINT = 900;

/**
 * `true` mientras la ventana mide menos de `COMPACT_BREAKPOINT` px. Sigue los cambios de tamaño en vivo
 * (girar el móvil, redimensionar). Sin `matchMedia` (tests) siempre es `false`.
 */
export function useIsCompact() {
  const query = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(`(max-width: ${COMPACT_BREAKPOINT - 1}px)`) : null;
  const compact = ref(query?.matches ?? false);
  const onChange = (e: MediaQueryListEvent) => (compact.value = e.matches);
  query?.addEventListener("change", onChange);
  onBeforeUnmount(() => query?.removeEventListener("change", onChange));
  return compact;
}
