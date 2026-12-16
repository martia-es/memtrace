/** Demo login: only for the Docker Compose demo (deploy/compose). The email must match deploy/compose/seed.sql. */
export const DEMO_USER_EMAIL = "demo@memtrace.local";

/** The demo session lasts a working day; after that the person clicks "Try the demo" again. */
export const DEMO_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export interface DemoSession {
  sessionToken: string;
  expires: Date;
}
