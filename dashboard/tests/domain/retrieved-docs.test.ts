import { describe, expect, it } from "vitest";
import type { SpanNodeDto } from "@contract";
import { retrievedDocs } from "@/domain/retrieved-docs";

const node = (output: unknown, attributes: Record<string, string> = {}, kind = "retriever") =>
  ({ kind, attributes, content: { output } }) as unknown as SpanNodeDto;

describe("retrievedDocs", () => {
  it("reads an output that is a list of strings", () => {
    expect(retrievedDocs(node(JSON.stringify(["a", "b"]))).map((d) => [d.rank, d.text])).toEqual([[1, "a"], [2, "b"]]);
  });
  it("prefers the stored chunks, with source and score", () => {
    const chunks = JSON.stringify([{ text: "x", source: "faq.md", score: 0.8 }]);
    expect(retrievedDocs(node('["a"]', { "memtrace.retriever.chunks": chunks }))).toEqual([{ rank: 1, text: "x", source: "faq.md", score: 0.8 }]);
  });
  it("reads a documents list with metadata", () => {
    expect(retrievedDocs(node({ documents: [{ page_content: "p", metadata: { source: "s" } }] }))[0]).toMatchObject({ text: "p", source: "s" });
  });
  it("ignores other spans and shapes", () => {
    expect(retrievedDocs(node('["a"]', {}, "tool"))).toEqual([]);
    expect(retrievedDocs(node('{"total": 3}'))).toEqual([]);
    expect(retrievedDocs(node("[1, 2]"))).toEqual([]);
    expect(retrievedDocs(node("plain text"))).toEqual([]);
  });
});
