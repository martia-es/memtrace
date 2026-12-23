import { computed, reactive, ref } from "vue";
import type { OrganizationThemeDto } from "@/application/identity-api";
import { assistantDisplayName, isDisplayMode, resolveMode, type AssistantDisplayMode } from "@/domain/assistant-display";

/**
 * Cómo ve la persona al asistente (ADR-063): modo permitido por la organización + preferencia personal.
 * Es de módulo y síncrono a propósito: `useChatDock().open` necesita decidir en el gesto del clic
 * (si no, el navegador bloquea la pestaña de pantalla completa).
 */
/** la preferencia vive en la cuenta: la rellena UserMenu con lo que dice /me */
const userMode = ref<AssistantDisplayMode | null>(null);
/** temas de organización por experimento, los rellena MainLayout con la lista de experimentos que ya carga */
const themes = reactive<Record<string, OrganizationThemeDto>>({});

export function setKnownThemes(experiments: Array<{ id: string; organizationTheme: OrganizationThemeDto }>): void {
  for (const e of experiments) themes[e.id] = e.organizationTheme;
}

/** Solo cambia el estado; quien lo llama guarda en la cuenta. */
export function setUserMode(mode: AssistantDisplayMode | null): void {
  userMode.value = isDisplayMode(mode) ? mode : null;
}

export const preferredMode = computed(() => userMode.value);

export function themeFor(experimentId: string): OrganizationThemeDto | null {
  return themes[experimentId] ?? null;
}

export function modeFor(experimentId: string): AssistantDisplayMode {
  return resolveMode(themeFor(experimentId), userMode.value);
}

export function useAssistantDisplay(experimentId: () => string | null) {
  const theme = computed(() => (experimentId() ? themeFor(experimentId()!) : null));
  return {
    theme,
    mode: computed(() => resolveMode(theme.value, userMode.value)),
    nameFor: (agentName: string) => assistantDisplayName(theme.value, agentName),
  };
}
