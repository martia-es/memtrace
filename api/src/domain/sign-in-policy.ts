/** Quién puede iniciar sesión (ADR-052, apartado de login): filtro opcional por dominio de email y proveedor OIDC genérico. */

export interface OidcProviderSettings {
  issuer: string;
  clientId: string;
  clientSecret: string;
  name: string;
}

/** `AUTH_ALLOWED_DOMAINS` («empresa.com, filial.es»). Lista vacía = sin filtro. */
export function parseAllowedDomains(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter((d) => d !== "");
}

/** Dominio exacto: `empresa.com` no admite `sub.empresa.com`. */
export function hasAllowedDomain(email: string, domains: string[]): boolean {
  return domains.includes(email.slice(email.lastIndexOf("@") + 1).toLowerCase());
}

/** El proveedor genérico solo existe si están las tres variables que necesita. */
export function readOidcProvider(env: Record<string, string | undefined>): OidcProviderSettings | null {
  const { OIDC_ISSUER: issuer, OIDC_CLIENT_ID: clientId, OIDC_CLIENT_SECRET: clientSecret } = env;
  if (!issuer || !clientId || !clientSecret) return null;
  return { issuer, clientId, clientSecret, name: env.OIDC_NAME || "SSO" };
}
