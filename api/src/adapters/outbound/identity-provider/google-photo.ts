import { MAX_AVATAR_BYTES, sniffAvatarMime } from "@/domain/avatar";

/**
 * Copia de la foto de la cuenta de Google, como data URI: la CSP del dashboard no deja pedir imágenes a terceros.
 * `undefined` = no se ha podido copiar (URL ajena a Google, error, timeout o demasiado grande), y entonces se conserva
 * la que hubiera.
 */
export async function fetchGooglePhoto(picture: unknown, fetchFn: typeof fetch = fetch): Promise<string | undefined> {
  if (typeof picture !== "string" || !URL.canParse(picture)) return undefined;
  const url = new URL(picture);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".googleusercontent.com")) return undefined;

  // sin seguir redirecciones: podrían llevar fuera de Google
  const response = await fetchFn(url, { redirect: "error", signal: AbortSignal.timeout(3000) });
  if (!response.ok || Number(response.headers.get("content-length") ?? 0) > MAX_AVATAR_BYTES) return undefined;
  const bytes = new Uint8Array(await response.arrayBuffer());
  const mime = bytes.byteLength > MAX_AVATAR_BYTES ? null : sniffAvatarMime(bytes);
  return mime ? `data:${mime};base64,${Buffer.from(bytes).toString("base64")}` : undefined;
}
