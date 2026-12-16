import type { Pool } from "pg";
import type { DemoSessionRepository } from "@/application/ports/demo-session-repository";

export class PostgresDemoSessionRepository implements DemoSessionRepository {
  constructor(private readonly pool: Pool) {}

  async createSession(email: string, sessionToken: string, expires: Date): Promise<boolean> {
    // same table and shape Auth.js uses with the database strategy (migration 001)
    const { rowCount } = await this.pool.query(
      `INSERT INTO sessions ("userId", expires, "sessionToken") SELECT id, $2, $3 FROM users WHERE email = $1`,
      [email, expires, sessionToken],
    );
    return (rowCount ?? 0) > 0;
  }
}
