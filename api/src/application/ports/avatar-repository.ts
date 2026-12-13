import type { Avatar } from "@/domain/avatar";

/** Puerto de salida de la foto de perfil. Cada escritura deja `users.image` con la foto efectiva. */
export interface AvatarRepository {
  /** Guarda la foto del proveedor; solo pasa a ser la efectiva si no hay una subida a mano. */
  setProviderImage(userId: string, image: string | null): Promise<void>;
  setUpload(userId: string, avatar: Avatar, imageUrl: string): Promise<void>;
  /** Quita la subida y vuelve a la foto del proveedor. */
  removeUpload(userId: string): Promise<void>;
  getUpload(userId: string): Promise<Avatar | null>;
}
