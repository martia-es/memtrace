/** Outbound port of the demo login: opens a database session for an existing user. */
export interface DemoSessionRepository {
  /** Stores a session for the user with this email. Returns false if there is no such user (the demo seed did not run). */
  createSession(email: string, sessionToken: string, expires: Date): Promise<boolean>;
}
