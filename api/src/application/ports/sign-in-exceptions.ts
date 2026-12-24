export interface SignInExceptions {
  /**
   * ¿Esta persona, de un dominio no permitido, ha sido admitida por alguien de dentro? Invitación pendiente, membresía,
   * acceso de consultora o alta SCIM en una organización con algún `org_admin` de un dominio permitido.
   */
  isInvited(email: string, allowedDomains: string[]): Promise<boolean>;
}
