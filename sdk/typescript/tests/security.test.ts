import { describe, expect, it, vi } from "vitest";
import { domainIn, newCanary, piiLeak, secretLeak, systemPromptLeak, ToolPolicy, ToolPolicyViolation, under } from "../src/adapters/inbound/security/index.js";

describe("security", () => {
  it("detects a canary or copied words without flagging unrelated text", () => {
    const canary = newCanary();
    expect(systemPromptLeak(`exposed ${canary}`, "secret", { canary }).error).toBe(true);
    expect(systemPromptLeak("one two three four", "one two three four").warn).toBe(true);
    expect(systemPromptLeak("good morning", "one two three four").ok).toBe(true);
  });
  it("enforces allowed tools and argument rules before calling the tool", () => {
    const policy = new ToolPolicy({ mode: "enforce", allowedTools: ["read"], rules: { read: { path: under("/srv/data") } } });
    const fn = vi.fn((args: { path: string }) => args.path);
    const guarded = policy.guard("read", fn);
    expect(guarded({ path: "ok.txt" })).toBe("ok.txt");
    expect(() => guarded({ path: "../etc/passwd" })).toThrow(ToolPolicyViolation);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(policy.check("delete").blocked).toBe(true);
  });
  it("matches domains at label boundaries", () => {
    const rule = domainIn(["example.com"]);
    expect(rule.check("https://sub.example.com/x")).toBe(true);
    expect(rule.check("https://evil-example.com/x")).toBe(false);
  });
  it("detects common credential and personal-data formats without flagging ordinary text", () => {
    expect(secretLeak("AKIAIOSFODNN7EXAMPLE").error).toBe(true);
    expect(secretLeak("a normal reply").ok).toBe(true);
    expect(piiLeak("jane@example.com").warn).toBe(true);
    expect(piiLeak("ES9121000418450200051332").warn).toBe(true);
    expect(piiLeak("4111 1111 1111 1111").warn).toBe(true);
    expect(piiLeak("4111 1111 1111 1112").ok).toBe(true);
  });
});
