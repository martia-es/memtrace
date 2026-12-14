import { describe, expect, it } from "vitest";
import { retrievedChunks } from "../src/domain/attributes.js";

describe("retrievedChunks", () => {
  it("keeps the metadata that has no field of its own", () => {
    const docs = [{ pageContent: "text", metadata: { source: "faq.pdf", id: "a1", score: 0.8, page: 3 } }, { text: "plain" }];
    expect(retrievedChunks(docs)).toEqual([{ text: "text", id: "a1", source: "faq.pdf", score: 0.8, metadata: { page: 3 } }, { text: "plain" }]);
  });
});
