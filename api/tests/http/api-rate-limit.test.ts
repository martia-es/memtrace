import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRateLimit, apiRateLimitsFromEnv, DEFAULT_API_RATE_LIMITS } from "@/application/api-rate-limit";
import { MemoryRateCounter } from "@/application/memory-rate-counter";

const state = { limiter: null as unknown as ApiRateLimit };
vi.mock("@/dependency-container", () => ({ getApiRateLimit: () => state.limiter }));
const http = await import("@/adapters/inbound/http/rate-limit");

const LIMITS = { caller: 2, organization: 3, expensive: 1, anonymous: 2 };
let now = 0;
const limiter = () => (state.limiter = new ApiRateLimit(new MemoryRateCounter(() => now), LIMITS, () => now));
const from = (xff: string) => new Request("http://x/api", { headers: { "x-forwarded-for": xff } });

afterEach(() => {
  now = 0;
  delete process.env.API_TRUSTED_PROXY_HOPS;
});

describe("API rate limits (ADR-092)", () => {
  it.each([
    ["user", () => http.limitUser("u1"), 2],
    ["API key", () => http.limitApiKey("mt_secret"), 2],
    ["organization", () => http.limitOrganization("o1"), 3],
    ["expensive", () => http.limitExpensive("u1"), 1],
    ["anonymous", () => http.limitAnonymous(from("1.1.1.1")), 2],
  ])("answers 429 with Retry-After past the %s limit, and resets with the next window", async (_name, hit, limit) => {
    limiter();
    now = 20_000;
    for (let i = 0; i < limit; i++) expect(await hit()).toBeNull();
    const refused = (await hit())!;
    expect(refused.status).toBe(429);
    expect(refused.headers.get("Retry-After")).toBe("40");
    now = 60_000;
    expect(await hit()).toBeNull();
  });

  it("counts only rejected credentials, then blocks that address before checking them", async () => {
    limiter();
    expect(await http.rejectedTooOften(from("2.2.2.2"))).toBeNull();
    await http.countRejected(from("2.2.2.2"));
    await http.countRejected(from("2.2.2.2"));
    expect((await http.rejectedTooOften(from("2.2.2.2")))?.status).toBe(429);
    expect(await http.rejectedTooOften(from("3.3.3.3"))).toBeNull();
  });

  it("takes the address added by the trusted proxy, not what the client wrote", () => {
    expect(http.clientIp(from("6.6.6.6, 10.0.0.1"))).toBe("10.0.0.1");
    process.env.API_TRUSTED_PROXY_HOPS = "2";
    expect(http.clientIp(from("6.6.6.6, 5.5.5.5, 10.0.0.1"))).toBe("5.5.5.5");
    expect(http.clientIp(new Request("http://x"))).toBe("unknown");
  });

  it("reads the limits from the environment and ignores invalid values", () => {
    expect(apiRateLimitsFromEnv({ API_RATE_LIMIT_PER_MINUTE: "5", API_ORG_RATE_LIMIT_PER_MINUTE: "no" })).toEqual({ ...DEFAULT_API_RATE_LIMITS, caller: 5 });
  });
});

/** Toda ruta pasa por una comprobación que cuenta la petición; una ruta nueva sin ella hace fallar este test. */
describe("every API route is rate limited", () => {
  const root = join(__dirname, "../../src/app/api");
  const routes = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? routes(join(dir, e.name)) : e.name === "route.ts" ? [join(dir, e.name)] : []));
  const LIMITED = /\b(requireUser|requirePermission|requireAnyPermission|requireExperimentRead|requireExperimentAccess|requireOrgAdmin|requireOrganizationPermission|requirePromptPermission|requireApprovalAccess|requireDatasetWrite|limitAnonymous|rejectedTooOften|scimGuard)\b/;
  const EXEMPT = ["v1/health/route.ts", "v1/health/ready/route.ts"];

  it("has no unlimited route outside the health checks", () => {
    const unlimited = routes(root).filter((f) => !LIMITED.test(readFileSync(f, "utf8"))).map((f) => relative(root, f));
    expect(unlimited.sort()).toEqual(EXEMPT.sort());
  });
});
