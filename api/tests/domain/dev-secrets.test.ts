import { describe, expect, it } from "vitest";
import { assertNoDevSecrets } from "@/domain/dev-secrets";

const env = { CLICKHOUSE_PASSWORD: "memtrace-dev-only", INGEST_INTERNAL_TOKEN: "x-dev-only\n", AUTH_SECRET: "a-real-secret" };

describe("development credentials in production", () => {
  it("refuses them, naming the variables and never their values", () => {
    expect(() => assertNoDevSecrets({ ...env, MEMTRACE_REJECT_DEV_SECRETS: "true" })).toThrow("Replace: CLICKHOUSE_PASSWORD, INGEST_INTERNAL_TOKEN");
    expect(() => assertNoDevSecrets({ ...env, MEMTRACE_REJECT_DEV_SECRETS: "true" })).not.toThrow(/memtrace-dev-only/);
  });

  it("accepts them in local development, where the variable is not set", () => {
    expect(() => assertNoDevSecrets(env)).not.toThrow();
  });

  it("starts with real ones", () => {
    expect(() => assertNoDevSecrets({ MEMTRACE_REJECT_DEV_SECRETS: "true", AUTH_SECRET: "a-real-secret" })).not.toThrow();
  });
});
