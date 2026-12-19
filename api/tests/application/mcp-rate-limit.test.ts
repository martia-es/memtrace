import { describe, expect, it } from "vitest";
import { createMcpRateLimit, DEFAULT_MCP_LIMIT_PER_MINUTE, mcpLimitFromEnv } from "@/application/mcp-rate-limit";

describe("MCP rate limit (ADR-110)", () => {
  it("refuses the request after the limit, with a Retry-After, and reopens on the next minute", () => {
    let clock = 0;
    const check = createMcpRateLimit(120, () => clock);
    for (let i = 0; i < 120; i++) expect(check("token-a").allowed).toBe(true);
    clock = 20_000;
    expect(check("token-a")).toMatchObject({ allowed: false, retryAfterSeconds: 40 });
    clock = 60_000;
    expect(check("token-a").allowed).toBe(true);
  });

  it("counts each token on its own", () => {
    const check = createMcpRateLimit(1);
    expect(check("token-a").allowed).toBe(true);
    expect(check("token-a").allowed).toBe(false);
    expect(check("token-b").allowed).toBe(true);
  });

  it("reads the limit from the environment and falls back to the default", () => {
    expect(mcpLimitFromEnv("30")).toBe(30);
    for (const bad of [undefined, "", "0", "-5", "abc", "1.5"]) expect(mcpLimitFromEnv(bad)).toBe(DEFAULT_MCP_LIMIT_PER_MINUTE);
  });
});
