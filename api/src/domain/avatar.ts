/** Foto de perfil: reglas de lo que se acepta al subirla. */

export const MAX_AVATAR_BYTES = 200 * 1024;

export type AvatarMime = "image/jpeg" | "image/png" | "image/webp";

export interface Avatar {
  bytes: Uint8Array;
  mime: AvatarMime;
}

/** El tipo sale de los primeros bytes del fichero, nunca de lo que declare quien lo sube. `null` si no es una imagen aceptada. */
export function sniffAvatarMime(bytes: Uint8Array): AvatarMime | null {
  const starts = (signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Ruta con la que las pantallas piden la foto subida; `version` cambia en cada subida para saltarse la caché. */
export function uploadedAvatarUrl(userId: string, version: number): string {
  return `/api/v1/users/${userId}/avatar?v=${version}`;
}

export function assistantAvatarUrl(organizationId: string, version: number): string {
  return `/api/v1/organizations/${organizationId}/assistant-avatar?v=${version}`;
}
