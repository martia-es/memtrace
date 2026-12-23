import { describe, expect, it } from "vitest";
import { detectFramework } from "@/domain/framework";

describe("detectFramework", () => {
  it("uses the explicit marker of the SDK", () => {
    expect(detectFramework("memtrace", { "memtrace.framework": "langgraph" })).toBe("LangGraph");
    expect(detectFramework("memtrace", { "memtrace.framework": "langchain" })).toBe("LangChain");
  });

  it("recognizes the native instrumentation scope of a framework", () => {
    expect(detectFramework("pydantic-ai", {})).toBe("Pydantic AI");
    expect(detectFramework("opentelemetry.instrumentation.langchain", {})).toBe("LangChain");
  });

  it("prefers the explicit marker over the scope", () => {
    expect(detectFramework("opentelemetry.instrumentation.langchain", { "memtrace.framework": "langgraph" })).toBe("LangGraph");
  });

  it("returns null for an unknown scope", () => {
    expect(detectFramework("my-own-scope", {})).toBeNull();
  });

  it("returns null for an unknown marker", () => {
    expect(detectFramework("memtrace", { "memtrace.framework": "crewai" })).toBeNull();
  });
});
