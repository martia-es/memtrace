import { limitAnonymous } from "@/adapters/inbound/http/rate-limit";
import { json } from "@/adapters/inbound/http/problem";
import { readOidcProvider } from "@/domain/sign-in-policy";

export const dynamic = "force-dynamic";

/** Para la pantalla de login, sin sesión: solo el nombre del botón del proveedor OIDC genérico, o null. */
export async function GET(request: Request) {
  const limited = await limitAnonymous(request);
  if (limited) return limited;
  const oidc = readOidcProvider(process.env);
  return json({ oidc: oidc ? { name: oidc.name } : null });
}
