import type { SignInExceptions } from "@/application/ports/sign-in-exceptions";
import { hasAllowedDomain } from "@/domain/sign-in-policy";

export interface SignInAttempt {
  provider: string | undefined;
  email: string | null | undefined;
  /** Claim `email_verified` del token; Entra no la envía. */
  emailVerified: unknown;
}

export class SignInPolicyService {
  constructor(
    private readonly allowedDomains: string[],
    private readonly exceptions: SignInExceptions,
  ) {}

  async allows({ provider, email, emailVerified }: SignInAttempt): Promise<boolean> {
    // Las invitaciones y SCIM enlazan por email: uno que el proveedor no da por verificado no vale.
    const unverified = emailVerified === false || emailVerified === "false";
    if (unverified && (provider === "oidc" || this.allowedDomains.length > 0)) return false;
    if (this.allowedDomains.length === 0) return true;
    if (!email) return false;
    return hasAllowedDomain(email, this.allowedDomains) || this.exceptions.isInvited(email, this.allowedDomains);
  }
}
