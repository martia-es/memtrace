export const MICROSOFT_PHOTO_SIZE = 96;

/**
 * Foto de la cuenta de Microsoft (Graph), como data URI. `null` = la cuenta no tiene foto; `undefined` = no se ha
 * podido saber (sin token, error, timeout), y entonces se conserva la que hubiera.
 */
export async function fetchMicrosoftPhoto(accessToken: string | undefined, fetchFn: typeof fetch = fetch): Promise<string | null | undefined> {
  if (!accessToken) return undefined;
  const size = `${MICROSOFT_PHOTO_SIZE}x${MICROSOFT_PHOTO_SIZE}`;
  const response = await fetchFn(`https://graph.microsoft.com/v1.0/me/photos/${size}/$value`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(3000),
  });
  if (response.status === 404) return null;
  if (!response.ok) return undefined;
  return `data:image/jpeg;base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`;
}
