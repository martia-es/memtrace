import { describe, expect, it } from "vitest";
import { parseCause } from "@/adapters/outbound/clickhouse/clickhouse-lesson-outcome-reader";

describe("parseCause", () => {
  it("keeps an empty error empty, as episodes store it", () => {
    expect(parseCause("chat | ")).toEqual({ step: "chat", error: "", silent: false });
    expect(parseCause("search | KeyError: 'id'")).toEqual({ step: "search", error: "KeyError: 'id'", silent: false });
    expect(parseCause("(sin error)")).toEqual({ step: "", error: "", silent: true });
  });
});
