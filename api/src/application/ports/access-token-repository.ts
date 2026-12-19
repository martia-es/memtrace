import type { AccessToken } from "@/domain/access-token";
import type { User } from "@/domain/identity";

/** Almacén de tokens de acceso personales (ADR-110). PostgreSQL, junto a la identidad. */
export interface AccessTokenRepository {
  /** Guarda el token por su hash (el valor en claro nunca llega aquí). */
  create(userId: string, name: string, tokenHash: string, tokenPrefix: string, expiresAt: Date): Promise<AccessToken>;
  /** Solo los vigentes (no revocados ni caducados) de esa persona, del más reciente al más antiguo. */
  listActive(userId: string): Promise<AccessToken[]>;
  /** Revoca un token propio. Devuelve false si no existe, no es de esa persona o ya estaba revocado. */
  revoke(userId: string, tokenId: string): Promise<boolean>;
  /** El usuario dueño de un token vigente (no revocado, no caducado) y el id del token, o null. */
  resolve(tokenHash: string): Promise<{ user: User; tokenId: string } | null>;
  /** Anota el último uso, como mucho una vez por minuto por token. */
  touch(tokenId: string): Promise<void>;
}
