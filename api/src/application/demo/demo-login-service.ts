import { randomBytes } from "node:crypto";
import type { DemoSessionRepository } from "@/application/ports/demo-session-repository";
import { DEMO_SESSION_TTL_MS, DEMO_USER_EMAIL, type DemoSession } from "@/domain/demo";

/**
 * Demo login for the Docker Compose demo. It is only built when MEMTRACE_DEMO_LOGIN=1 (see the dependency container), which only
 * the Compose file sets: Kubernetes and Helm never do, so there the endpoint answers 404 and this code never runs.
 */
export class DemoLoginService {
  constructor(
    private readonly sessions: DemoSessionRepository,
    private readonly now: () => number = Date.now,
  ) {}

  /** Opens a session for the seeded demo user, or returns null if the demo user does not exist. */
  async login(): Promise<DemoSession | null> {
    const session: DemoSession = {
      sessionToken: randomBytes(32).toString("base64url"),
      expires: new Date(this.now() + DEMO_SESSION_TTL_MS),
    };
    const created = await this.sessions.createSession(DEMO_USER_EMAIL, session.sessionToken, session.expires);
    return created ? session : null;
  }
}
