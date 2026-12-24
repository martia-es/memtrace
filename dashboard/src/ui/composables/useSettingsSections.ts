import type { ExperimentDto, MembersResponseDto, OrganizationDto } from "@/application/identity-api";
import { t } from "../i18n";
import { TAB_ICONS } from "../tab-icons";
import { canManageExperiment, canManageOrg } from "./useAdminDirectory";
import { hasPermission } from "./usePermissions";

/** Una entrada del menú izquierdo del modal de Settings. */
export interface SettingsSection {
  id: string;
  label: string;
  /** path de un icono de 24x24 */
  icon: string;
  /** Cabecera del grupo, ya traducida: dos secciones seguidas con el mismo texto comparten cabecera. */
  group: string;
  count?: number;
}

/** Conserva el orden; la cabecera de grupo solo acompaña a la primera sección de cada grupo. */
export function withGroupHeaders(sections: readonly SettingsSection[]): { section: SettingsSection; header: string | null }[] {
  return sections.map((section, i) => ({ section, header: sections[i - 1]?.group === section.group ? null : section.group }));
}

export const ORG_ICONS = {
  experiments: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3",
  members: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  approvals: "M9 12l2 2 4-4M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  risk: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v4M12 16h.01",
  data: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  partners: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  identity: "M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 17c0-2 1.5-3 3-3s3 1 3 3M14 9h4M14 13h4",
  ai: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  appearance: "M4 20c3 0 5-1 5-4a3 3 0 0 1 6 0c0 3-4 4-11 4zM15 10l5-6",
};

const memberCount = (data: MembersResponseDto | undefined) => (data?.members.length ?? 0) + (data?.pendingInvitations.length ?? 0);

/** Secciones de una organización: experimentos siempre; el resto solo para org_admin (cada una con su permiso). */
export function organizationSections(organization: OrganizationDto, experiments: readonly ExperimentDto[], members: MembersResponseDto | undefined): SettingsSection[] {
  const isOrgAdmin = canManageOrg(organization);
  const workspace = t("adminOrganizationPage.workspace");
  const governance = t("adminOrganizationPage.governance");
  const org = t("adminOrganizationPage.organization");
  const list: SettingsSection[] = [{ id: "experiments", label: t("adminOrganizationPage.experiments"), icon: ORG_ICONS.experiments, group: workspace, count: experiments.length }];
  if (!isOrgAdmin) return list;
  list.push({ id: "members", label: t("adminOrganizationPage.members"), icon: ORG_ICONS.members, group: workspace, count: memberCount(members) });
  list.push({ id: "approvals", label: t("adminOrganizationPage.approvals"), icon: ORG_ICONS.approvals, group: governance });
  if (hasPermission(organization, "retention:manage") || hasPermission(organization, "governance:read")) {
    list.push({ id: "risk", label: t("adminOrganizationPage.risk_retention"), icon: ORG_ICONS.risk, group: governance });
  }
  if (hasPermission(organization, "audit:read")) list.push({ id: "data", label: t("adminOrganizationPage.data_protection"), icon: ORG_ICONS.data, group: governance });
  list.push({ id: "partners", label: t("adminOrganizationPage.partners"), icon: ORG_ICONS.partners, group: org });
  list.push({ id: "ai-model", label: t("aiModel.section"), icon: ORG_ICONS.ai, group: org });
  list.push({ id: "identity", label: t("adminOrganizationPage.identity"), icon: ORG_ICONS.identity, group: org });
  list.push({ id: "appearance", label: t("adminOrganizationPage.appearance"), icon: ORG_ICONS.appearance, group: org });
  return list;
}

/** Secciones de un experimento, en el orden en que se configura un agente: conectar, acceso, configuración y datos. */
export function experimentSections(experiment: ExperimentDto, keyCount: number | null, members: MembersResponseDto | undefined): SettingsSection[] {
  const start = t("settingsModal.group_get_started");
  const access = t("settingsModal.group_access");
  const config = t("settingsModal.group_configuration");
  const data = t("settingsModal.group_data");
  const list: SettingsSection[] = [
    { id: "connect", label: t("adminExperimentPage.connect"), icon: TAB_ICONS.plug, group: start },
    { id: "keys", label: t("adminExperimentPage.api_keys"), icon: TAB_ICONS.key, group: access, count: keyCount ?? undefined },
  ];
  if (canManageExperiment(experiment)) list.push({ id: "members", label: t("adminExperimentPage.members"), icon: ORG_ICONS.members, group: access, count: memberCount(members) });
  list.push({ id: "score-configs", label: t("adminExperimentPage.score_configs"), icon: TAB_ICONS.sliders, group: config });
  if (hasPermission(experiment, "approval:manage")) list.push({ id: "approvals", label: t("adminExperimentPage.approvals"), icon: TAB_ICONS.check, group: config });
  if (hasPermission(experiment, "data:export")) list.push({ id: "export", label: t("adminExperimentPage.export"), icon: TAB_ICONS.download, group: data });
  return list;
}

/** La sección pedida si existe en el menú; si no, la primera (Connect o Experiments). */
export function resolveSection(sections: readonly SettingsSection[], wanted: string | undefined): string {
  return sections.find((s) => s.id === wanted)?.id ?? sections[0]?.id ?? "";
}
