/** Se ejecuta una vez al arrancar el servidor de Next: con una credencial de desarrollo en producción, no arranca. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertNoDevSecrets } = await import("@/domain/dev-secrets");
  try {
    assertNoDevSecrets(process.env);
  } catch (error) {
    console.error(`[memtrace-api] ${(error as Error).message}`);
    process.exit(1);
  }
}
