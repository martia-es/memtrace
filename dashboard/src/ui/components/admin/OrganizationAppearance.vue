<script setup lang="ts">
import { computed, inject, reactive, ref, watch } from "vue";
import { useQuasar } from "quasar";
import { EMPTY_THEME, type OrganizationDto, type OrganizationThemeDto } from "@/application/identity-api";
import { CURRENT_EXPERIMENT } from "@/dependency-container";
import { useIdentityApi } from "../../composables/useIdentityApi";
import { applyOrganizationTheme, themeCssVars } from "../../composables/useOrganizationTheme";
import { ASSISTANT_DISPLAY_MODES, MODE_LABELS, type AssistantDisplayMode } from "@/domain/assistant-display";
import { notifyErrorWith } from "../../composables/useAdminDirectory";
import Button from "../Button.vue";
import SegmentedControl from "../SegmentedControl.vue";
import ToggleChip from "../ToggleChip.vue";
import PersonAvatar from "../assistants/PersonAvatar.vue";
import { toSquarePhoto } from "../../composables/toSquarePhoto";
import { CHART_PRESETS } from "../../chart-theme";
import { t } from "../../i18n";

/** Apariencia de la organización (ADR-019, ADR-063): colores, esquinas, fuente y cómo se ve el asistente. Solo org_admin la cambia. */
const props = defineProps<{ organization: OrganizationDto; canManage: boolean }>();
const emit = defineEmits<{ saved: [] }>();

const api = useIdentityApi();
const $q = useQuasar();
const currentExperiment = inject(CURRENT_EXPERIMENT, computed(() => null));

const DEFAULT_ACCENT = "#00857f";
const DEFAULT_SECONDARY = "#ff6b4a";
// "Default" = sin override: el 4/6/8 px del diseño Mediterráneo (ADR-048); el resto lo reemplaza
const RADIUS_OPTIONS: { label: string; value: OrganizationThemeDto["radiusPreset"] }[] = [
  { get label() { return t("organizationAppearance.default2"); }, value: null },
  { get label() { return t("organizationAppearance.sharp"); }, value: "sharp" as const },
  { get label() { return t("organizationAppearance.soft"); }, value: "soft" as const },
  { get label() { return t("organizationAppearance.round"); }, value: "round" as const },
];

const FONT_OPTIONS: { label: string; value: OrganizationThemeDto["fontPreset"] }[] = [
  { get label() { return t("organizationAppearance.default2"); }, value: null },
  { get label() { return t("organizationAppearance.system"); }, value: "system" },
  { get label() { return t("organizationAppearance.serif"); }, value: "serif" },
  { get label() { return t("organizationAppearance.humanist"); }, value: "humanist" },
];

type Look = Pick<OrganizationThemeDto, "accentColor" | "secondaryColor" | "radiusPreset" | "fontPreset">;
/** Temas predefinidos: solo rellenan el formulario, no se guarda cuál se eligió. */
const THEME_PRESETS: Array<{ id: string; label: string; look: Look }> = [
  { id: "mediterranean", get label() { return t("organizationAppearance.theme_mediterranean"); }, look: { accentColor: null, secondaryColor: null, radiusPreset: null, fontPreset: null } },
  { id: "ocean", get label() { return t("organizationAppearance.theme_ocean"); }, look: { accentColor: "#1d4ed8", secondaryColor: "#f59e0b", radiusPreset: "soft", fontPreset: null } },
  { id: "forest", get label() { return t("organizationAppearance.theme_forest"); }, look: { accentColor: "#2f6b3a", secondaryColor: "#c9971f", radiusPreset: null, fontPreset: "humanist" } },
  { id: "graphite", get label() { return t("organizationAppearance.theme_graphite"); }, look: { accentColor: "#334155", secondaryColor: "#0ea5e9", radiusPreset: "sharp", fontPreset: null } },
];
const isPreset = (look: Look) => (Object.keys(look) as Array<keyof Look>).every((key) => draft[key] === look[key]);

const PALETTES: Array<{ value: OrganizationThemeDto["chartPreset"]; id: string; label: string }> = [
  { value: null, id: "mediterranean", get label() { return t("organizationAppearance.palette_mediterranean"); } },
  { value: "accessible", id: "accessible", get label() { return t("organizationAppearance.palette_accessible"); } },
  { value: "sober", id: "sober", get label() { return t("organizationAppearance.palette_sober"); } },
];
const swatches = (value: OrganizationThemeDto["chartPreset"]) => (value ? CHART_PRESETS[value].light : chartColorsDefault).slice(0, 5);
const chartColorsDefault = ["#00b3ad", "#ff6b4a", "#0a5c8f", "#ffb820", "#c9a27a"];

const draft = reactive<OrganizationThemeDto>({ ...EMPTY_THEME });
const saving = ref(false);

function syncDraft(theme: OrganizationThemeDto) {
  Object.assign(draft, theme, { assistantAllowedModes: theme.assistantAllowedModes ? [...theme.assistantAllowedModes] : null });
}
// subir o quitar el avatar no puede borrar lo que aún no se ha guardado: se vigila el resto del tema
const editable = (theme: OrganizationThemeDto) => JSON.stringify({ ...theme, assistantAvatarUrl: null });
watch(() => `${props.organization.id}:${editable(props.organization.theme)}`, () => syncDraft(props.organization.theme), { immediate: true });
watch(() => props.organization.theme.assistantAvatarUrl, (url) => (draft.assistantAvatarUrl = url));

const dirty = computed(() => editable(draft) !== editable(props.organization.theme));

// modos que la organización ofrece: null = todos. El modo por defecto siempre es uno de ellos.
const allowed = computed(() => draft.assistantAllowedModes ?? [...ASSISTANT_DISPLAY_MODES]);
function toggleMode(mode: AssistantDisplayMode) {
  const next = allowed.value.includes(mode) ? allowed.value.filter((m) => m !== mode) : ASSISTANT_DISPLAY_MODES.filter((m) => m === mode || allowed.value.includes(m));
  if (next.length === 0) return; // al menos un modo
  draft.assistantAllowedModes = next.length === ASSISTANT_DISPLAY_MODES.length ? null : [...next];
  if (draft.assistantDefaultMode && !next.includes(draft.assistantDefaultMode)) draft.assistantDefaultMode = null;
}

const MODE_OPTIONS = ASSISTANT_DISPLAY_MODES.map((m) => ({ value: m, label: MODE_LABELS[m], testid: `allow-${m}` }));
const DEFAULT_OPTIONS = computed(() => allowed.value.map((m) => ({ value: m, label: MODE_LABELS[m], testid: `default-${m}` })));
/** El selector múltiple devuelve la lista nueva; el cambio es un solo modo, que reutiliza toggleMode (mínimo uno, orden estable). */
function onAllowedChange(next: AssistantDisplayMode[]) {
  const changed = ASSISTANT_DISPLAY_MODES.find((m) => next.includes(m) !== allowed.value.includes(m));
  if (changed) toggleMode(changed);
}

// la vista previa pinta con las mismas variables que aplicará el tema, pero acotadas a este recuadro
const previewStyle = computed(() => themeCssVars(draft));
const previewName = computed(() => draft.assistantName?.trim() || t("organizationAppearance.weather_assistant"));

async function save() {
  saving.value = true;
  try {
    const updated = await api.updateOrganizationTheme(props.organization.id, { ...draft, assistantName: draft.assistantName?.trim() || null, welcomeMessage: draft.welcomeMessage?.trim() || null });
    // aplica ya el cambio si la organización es la del experimento abierto; si no, MainLayout lo hará al navegar
    if (currentExperiment.value?.organizationId === props.organization.id) applyOrganizationTheme(updated.theme);
    emit("saved");
    $q.notify({ message: t("organizationAppearance.appearance_updated"), color: "positive", timeout: 2000 });
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationAppearance.could_not_update_appearance"), error);
  } finally {
    saving.value = false;
  }
}

function reset() {
  Object.assign(draft, EMPTY_THEME, { assistantAvatarUrl: draft.assistantAvatarUrl });
}

const avatarInput = ref<HTMLInputElement | null>(null);
const uploading = ref(false);

/** El avatar se guarda al momento, sin pasar por «Guardar apariencia». */
async function changeAvatar(change: () => Promise<string | null>) {
  uploading.value = true;
  try {
    draft.assistantAvatarUrl = await change();
    if (currentExperiment.value?.organizationId === props.organization.id) applyOrganizationTheme({ ...props.organization.theme, assistantAvatarUrl: draft.assistantAvatarUrl });
    emit("saved");
  } catch (error) {
    notifyErrorWith($q.notify, t("organizationAppearance.could_not_update_appearance"), error);
  } finally {
    uploading.value = false;
  }
}

function pickedAvatar() {
  const file = avatarInput.value?.files?.[0];
  if (file) void changeAvatar(async () => (await api.uploadAssistantAvatar(props.organization.id, await toSquarePhoto(file))).image);
  if (avatarInput.value) avatarInput.value.value = "";
}

const removeAvatar = () => changeAvatar(async () => (await api.removeAssistantAvatar(props.organization.id), null));
</script>

<template>
  <div class="appearance">
    <p class="adm-hint">
      {{ t("organizationAppearance.brand_the_dashboard_and_the_assistant") }}
    </p>

    <div class="adm-card appearance-form">
      <h4 class="section">{{ t("organizationAppearance.themes") }}</h4>
      <div class="chips">
        <ToggleChip v-for="preset in THEME_PRESETS" :key="preset.id" :pressed="isPreset(preset.look)" :disabled="!canManage" :data-testid="`theme-${preset.id}`" @click="Object.assign(draft, preset.look)">
          <span class="swatch" :style="{ background: preset.look.accentColor ?? DEFAULT_ACCENT }" aria-hidden="true" />
          <span class="swatch" :style="{ background: preset.look.secondaryColor ?? DEFAULT_SECONDARY }" aria-hidden="true" />
          {{ preset.label }}
        </ToggleChip>
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.accent_color") }}</span>
        <div class="color-input">
          <input v-if="canManage" type="color" :value="draft.accentColor ?? DEFAULT_ACCENT" :aria-label="t('organizationAppearance.accent_color')" @input="draft.accentColor = ($event.target as HTMLInputElement).value" />
          <span class="adm-code">{{ draft.accentColor ?? t("organizationAppearance.default") }}</span>
        </div>
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.corner_style") }}</span>
        <SegmentedControl size="sm" :disabled="!canManage" :options="RADIUS_OPTIONS" :model-value="draft.radiusPreset" @update:model-value="draft.radiusPreset = $event as OrganizationThemeDto['radiusPreset']" />
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.secondary_color") }}</span>
        <div class="color-input">
          <input v-if="canManage" type="color" :value="draft.secondaryColor ?? DEFAULT_SECONDARY" :aria-label="t('organizationAppearance.secondary_color')" @input="draft.secondaryColor = ($event.target as HTMLInputElement).value" />
          <span class="adm-code">{{ draft.secondaryColor ?? t("organizationAppearance.default") }}</span>
          <Button v-if="canManage && draft.secondaryColor" @click="draft.secondaryColor = null">{{ t("organizationAppearance.clear") }}</Button>
        </div>
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.font") }}</span>
        <SegmentedControl size="sm" :disabled="!canManage" :options="FONT_OPTIONS" :model-value="draft.fontPreset" @update:model-value="draft.fontPreset = $event as OrganizationThemeDto['fontPreset']" />
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.chart_palette") }}</span>
        <div class="chips">
          <ToggleChip v-for="palette in PALETTES" :key="palette.id" :pressed="draft.chartPreset === palette.value" :disabled="!canManage" :data-testid="`palette-${palette.id}`" @click="draft.chartPreset = palette.value">
            <span v-for="color in swatches(palette.value)" :key="color" class="swatch" :style="{ background: color }" aria-hidden="true" />
            {{ palette.label }}
          </ToggleChip>
        </div>
      </div>

      <h4 class="section">{{ t("organizationAppearance.assistant") }}</h4>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.avatar") }}</span>
        <div class="color-input">
          <PersonAvatar :name="previewName" email="" :image="draft.assistantAvatarUrl" :size="44" />
          <input ref="avatarInput" type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="avatar-input" @change="pickedAvatar" />
          <Button v-if="canManage" :loading="uploading" @click="avatarInput?.click()">{{ t("organizationAppearance.upload_avatar") }}</Button>
          <Button v-if="canManage && draft.assistantAvatarUrl" :disabled="uploading" data-testid="avatar-remove" @click="removeAvatar">{{ t("organizationAppearance.clear") }}</Button>
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="assistant-welcome">{{ t("organizationAppearance.welcome_message") }}</label>
        <textarea id="assistant-welcome" :value="draft.welcomeMessage ?? ''" class="text-input welcome" rows="2" maxlength="200" :disabled="!canManage" @input="draft.welcomeMessage = ($event.target as HTMLTextAreaElement).value || null" />
      </div>

      <div class="field">
        <label class="field-label" for="assistant-name">{{ t("organizationAppearance.assistant_name") }}</label>
        <input id="assistant-name" v-model="draft.assistantName" class="text-input" type="text" maxlength="40" :placeholder="t('organizationAppearance.name_of_the_agent')" :disabled="!canManage" />
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.available_views") }}</span>
        <SegmentedControl size="sm" multiple :disabled="!canManage" :options="MODE_OPTIONS" :model-value="allowed" @update:model-value="onAllowedChange($event as AssistantDisplayMode[])" />
      </div>

      <div class="field">
        <span class="field-label">{{ t("organizationAppearance.default_view") }}</span>
        <SegmentedControl size="sm" :disabled="!canManage" :options="DEFAULT_OPTIONS" :model-value="draft.assistantDefaultMode ?? allowed[0]" @update:model-value="draft.assistantDefaultMode = $event as AssistantDisplayMode" />
      </div>

      <div class="preview" :style="previewStyle" :aria-label="t('organizationAppearance.preview')" data-testid="appearance-preview">
        <div class="preview-bar"><span class="preview-dot" aria-hidden="true" /><b>{{ previewName }}</b><span class="preview-env">{{ t("organizationAppearance.pro") }}</span><span class="preview-tag">{{ t("organizationAppearance.highlight") }}</span></div>
        <div class="preview-msg agent">{{ draft.welcomeMessage || t("organizationAppearance.hi_ask_me_about_the_weather") }}</div>
        <div class="preview-msg user">{{ t("organizationAppearance.what_is_it_like_in_seville") }}</div>
        <button type="button" class="preview-send" tabindex="-1">{{ t("organizationAppearance.send") }}</button>
      </div>

      <div v-if="canManage" class="actions">
        <Button @click="reset">{{ t("organizationAppearance.reset_to_default") }}</Button>
        <Button variant="primary" :disabled="saving || !dirty" @click="save">{{ t("organizationAppearance.save_appearance") }}</Button>
      </div>
      <p v-else class="adm-hint">{{ t("organizationAppearance.only_an_org_admin_can_change") }}</p>
    </div>
  </div>
</template>

<style scoped>
.appearance {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.appearance-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.field-label {
  font-size: var(--mt-fs-md);
  font-weight: 600;
}
.color-input {
  display: flex;
  align-items: center;
  gap: 10px;
}
.color-input input[type="color"] {
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
  background: none;
  cursor: pointer;
}
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.swatch { display: inline-block; width: 12px; height: 12px; border-radius: var(--mt-radius-xs); }
.welcome { width: min(360px, 100%); resize: vertical; }
.section {
  margin: 4px 0 -6px;
  font-size: var(--mt-fs-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--mt-muted);
}
.text-input {
  width: min(220px, 100%);
  padding: 7px 10px;
  font: inherit;
  color: var(--mt-ink);
  background: var(--mt-card);
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
}
.preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  font-family: var(--mt-sans);
  background: var(--mt-bg);
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg);
}
.preview-bar { display: flex; align-items: center; gap: 8px; font-size: var(--mt-fs-md); }
.preview-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--mt-accent); }
.preview-env { font-family: var(--mt-mono); font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.preview-tag { margin-left: auto; padding: 1px 8px; font-size: var(--mt-fs-sm); font-weight: 700; color: var(--mt-highlight-ink); background: var(--mt-highlight-soft); border-radius: var(--mt-radius-xs); }
.preview-msg { max-width: 80%; padding: 8px 11px; font-size: var(--mt-fs-md); border-radius: calc(var(--mt-radius-lg) + 4px); }
.preview-msg.agent { align-self: flex-start; color: var(--mt-ink); background: color-mix(in srgb, var(--mt-accent) 9%, var(--mt-card)); border-bottom-left-radius: var(--mt-radius-xs); }
.preview-msg.user { align-self: flex-end; color: var(--mt-accent-ink); background: var(--mt-accent); border-bottom-right-radius: var(--mt-radius-xs); }
.preview-send { align-self: flex-end; padding: 6px 14px; font: inherit; font-size: var(--mt-fs-md); font-weight: 700; color: var(--mt-accent-ink); background: var(--mt-accent); border: none; border-radius: var(--mt-radius-sm); }
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
