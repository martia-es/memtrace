import { describe, expect, it, vi } from "vitest";
import { SignInPolicyService } from "@/application/sign-in-policy-service";
import { hasAllowedDomain, parseAllowedDomains, readOidcProvider } from "@/domain/sign-in-policy";

const service = (domains: string[], invited = false) => {
  const isInvited = vi.fn().mockResolvedValue(invited);
  return { isInvited, policy: new SignInPolicyService(domains, { isInvited }) };
};
const attempt = (email: string, emailVerified: unknown = true, provider = "google") => ({ email, emailVerified, provider });

describe("sign-in policy", () => {
  it("parses the list and matches the exact domain", () => {
    expect(parseAllowedDomains(" Empresa.com, @filial.es ,")).toEqual(["empresa.com", "filial.es"]);
    expect(parseAllowedDomains(undefined)).toEqual([]);
    expect(hasAllowedDomain("Ana@EMPRESA.com", ["empresa.com"])).toBe(true);
    expect(hasAllowedDomain("ana@sub.empresa.com", ["empresa.com"])).toBe(false);
    expect(hasAllowedDomain("empresa.com@otra.com", ["empresa.com"])).toBe(false);
  });

  it("lets anyone in without a filter", async () => {
    expect(await service([]).policy.allows(attempt("x@otra.com"))).toBe(true);
  });

  it("rejects other domains unless invited", async () => {
    expect(await service(["empresa.com"]).policy.allows(attempt("x@otra.com"))).toBe(false);
    expect(await service(["empresa.com"], true).policy.allows(attempt("x@otra.com"))).toBe(true);
    expect(await service(["empresa.com"]).policy.allows(attempt("x@empresa.com"))).toBe(true);
  });

  it("rejects unverified emails with a filter, and always for the generic provider", async () => {
    expect(await service(["empresa.com"]).policy.allows(attempt("x@empresa.com", false))).toBe(false);
    expect(await service([]).policy.allows(attempt("x@empresa.com", "false", "oidc"))).toBe(false);
    expect(await service([]).policy.allows(attempt("x@empresa.com", undefined, "oidc"))).toBe(true);
  });

  it("builds the generic provider only when complete", () => {
    const env = { OIDC_ISSUER: "https://sso.x", OIDC_CLIENT_ID: "id", OIDC_CLIENT_SECRET: "s" };
    expect(readOidcProvider(env)?.name).toBe("SSO");
    expect(readOidcProvider({ ...env, OIDC_CLIENT_SECRET: "" })).toBeNull();
  });
});
