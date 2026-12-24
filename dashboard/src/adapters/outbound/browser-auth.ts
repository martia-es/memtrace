/** Llamadas fetch al flujo de Auth.js (CSRF, sign-in, sign-out): no son el puerto IdentityApi, viven aquí para que solo esta capa toque `fetch` directamente. */

export async function fetchCsrfToken(): Promise<string> {
  const res = await fetch("/api/auth/csrf", { credentials: "include" });
  const { csrfToken } = (await res.json()) as { csrfToken: string };
  return csrfToken;
}

export async function postSignOut(csrfToken: string, callbackUrl: string): Promise<void> {
  await fetch("/api/auth/signout", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken, callbackUrl }),
  });
}

/** The Docker Compose demo only: does this server offer the demo login? Any failure means "no" (Kubernetes and Helm answer enabled: false). */
export async function fetchDemoLoginEnabled(): Promise<boolean> {
  try {
    const res = await fetch("/api/v1/demo/login", { credentials: "include" });
    if (!res.ok) return false;
    return ((await res.json()) as { enabled?: boolean }).enabled === true;
  } catch {
    return false;
  }
}

/** Opens the demo session (the server sets the cookie). Returns false if the server refused. */
export async function postDemoLogin(): Promise<boolean> {
  const res = await fetch("/api/v1/demo/login", { method: "POST", credentials: "include" });
  return res.ok;
}

/** The generic OIDC provider, when the installation configures one. Any failure means "none". */
export async function fetchOidcProviderName(): Promise<string | null> {
  try {
    const res = await fetch("/api/v1/auth-providers", { credentials: "include" });
    if (!res.ok) return null;
    return ((await res.json()) as { oidc?: { name?: string } | null }).oidc?.name ?? null;
  } catch {
    return null;
  }
}
