/**
 * Las credenciales de desarrollo del repositorio son públicas y todas terminan en `dev-only` (ADR-087). En producción
 * (`MEMTRACE_REJECT_DEV_SECRETS=true`, lo pone el chart de Helm) no se arranca con ninguna.
 */
export function devSecretsIn(env: Record<string, string | undefined>): string[] {
  return Object.entries(env)
    .filter(([, value]) => value?.trim().endsWith("dev-only"))
    .map(([name]) => name)
    .sort();
}

/** Lanza nombrando las variables (nunca sus valores). Sin la variable de producción no comprueba nada. */
export function assertNoDevSecrets(env: Record<string, string | undefined>): void {
  if (env.MEMTRACE_REJECT_DEV_SECRETS !== "true") return;
  const found = devSecretsIn(env);
  if (found.length > 0) throw new Error(`Development credentials (*-dev-only) are public and cannot be used here. Replace: ${found.join(", ")}`);
}
