import { limitAnonymous } from "@/adapters/inbound/http/rate-limit";
import { getDemoLogin } from "@/dependency-container";
import { json, problem } from "@/adapters/inbound/http/problem";

export const dynamic = "force-dynamic";

/** Tells the login page whether to show "Try the demo". Always 200; `enabled` is only true in the Docker Compose demo. */
export function GET() {
  return json({ enabled: getDemoLogin() !== null });
}

/** Opens a session for the seeded demo user and sets the Auth.js cookie. 404 when the demo login is off (Kubernetes, Helm). */
export async function POST(request: Request) {
  const limited = await limitAnonymous(request);
  if (limited) return limited;
  const demo = getDemoLogin();
  if (!demo) return problem(404, "Not found");
  const session = await demo.login();
  if (!session) return problem(503, "Demo user missing", "The demo seed did not run. Restart the demo with `make demo`.");
  const cookie = [
    `authjs.session-token=${session.sessionToken}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${session.expires.toUTCString()}`,
  ].join("; ");
  const response = json({ ok: true });
  response.headers.append("Set-Cookie", cookie);
  return response;
}
