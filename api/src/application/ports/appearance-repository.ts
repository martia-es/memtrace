import type { Avatar } from "@/domain/avatar";
import type { AssistantDisplayMode } from "@/domain/identity";

/** Puerto de salida de la apariencia: avatar del asistente y preferencias de la persona. */
export interface AppearanceRepository {
  /** Guarda el avatar y deja su URL en el tema de la organización. */
  setAssistantAvatar(organizationId: string, avatar: Avatar, imageUrl: string): Promise<void>;
  removeAssistantAvatar(organizationId: string): Promise<void>;
  getAssistantAvatar(organizationId: string): Promise<Avatar | null>;
  getAssistantMode(userId: string): Promise<AssistantDisplayMode | null>;
  setAssistantMode(userId: string, mode: AssistantDisplayMode | null): Promise<void>;
}
