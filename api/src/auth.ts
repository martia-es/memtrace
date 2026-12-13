import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import PostgresAdapter from "@auth/pg-adapter";
import { createPool, configFromEnv } from "@/adapters/outbound/postgres/client";
import { fetchGooglePhoto } from "@/adapters/outbound/identity-provider/google-photo";
import { fetchMicrosoftPhoto, MICROSOFT_PHOTO_SIZE } from "@/adapters/outbound/identity-provider/microsoft-photo";
import { getAvatars, getExternalAccess, getIdentity } from "@/dependency-container";

const pool = createPool(configFromEnv());

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PostgresAdapter(pool),
  session: { strategy: "database" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    MicrosoftEntraID({
      id: "microsoft",
      profilePhotoSize: MICROSOFT_PHOTO_SIZE,
      clientId: process.env.MICROSOFT_APPLICATION_ID,
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
      issuer: `https://login.microsoftonline.com/${process.env.MICROSOFT_TENANT_ID}/v2.0`,
    }),
  ],
  events: {
    // Cada inicio de sesión: los grupos del token (y lo que SCIM ya sepa de esta cuenta) deciden sus roles externos (ADR-052).
    // Un fallo aquí no debe impedir entrar: la persona conserva el acceso que ya tenía.
    async signIn({ user, account, profile }) {
      if (!user.id) return;
      // La foto del proveedor se refresca en cada login (Auth.js solo la guarda al crear la cuenta). Tampoco impide entrar.
      try {
        const photo = account?.provider === "microsoft" ? await fetchMicrosoftPhoto(account.access_token) : await fetchGooglePhoto(profile?.picture);
        if (photo !== undefined) await getAvatars().syncProviderImage(user.id, photo);
      } catch (error) {
        console.error("[memtrace-api] profile photo sync failed:", error);
      }
      try {
        await getExternalAccess().externalAccessService.onLogin(user.id, user.email, (profile ?? null) as Record<string, unknown> | null);
      } catch (error) {
        console.error("[memtrace-api] external access reconciliation failed:", error);
      }
    },
    // Primer login de esta persona: aplica cualquier invitación pendiente a su email (ADR-014).
    async createUser({ user }) {
      if (!user.id || !user.email) return;
      await getIdentity().identityRepository.applyPendingInvitations(user.id, user.email);
    },
  },
});
