import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "@/domain/markdown";

const text = (value: string) => ({ type: "text", text: value });

describe("parseInline", () => {
  it("reads bold and italic", () => {
    expect(parseInline("a **bold** and *one* or _two_")).toEqual([
      text("a "),
      { type: "bold", text: "bold" },
      text(" and "),
      { type: "italic", text: "one" },
      text(" or "),
      { type: "italic", text: "two" },
    ]);
  });

  it("leaves underscores inside a word alone", () => {
    expect(parseInline("snake_case_name")).toEqual([text("snake_case_name")]);
  });

  it("keeps http, https and mailto links", () => {
    for (const href of ["http://example.com", "https://example.com/a", "mailto:team@example.com"]) {
      expect(parseInline(`[go](${href})`)).toEqual([{ type: "link", text: "go", href }]);
    }
  });

  it("keeps an unsafe link as plain text", () => {
    for (const source of ["[go](javascript:alert)", "[go](JavaScript:alert)", "[go](data:text/html,x)"]) {
      expect(parseInline(source)).toEqual([text(source)]);
    }
  });
});

describe("parseMarkdown", () => {
  it("reads headings of levels 1 to 3", () => {
    expect(parseMarkdown("# One\n## Two\n### Three")).toEqual([
      { type: "heading", level: 1, content: [text("One")] },
      { type: "heading", level: 2, content: [text("Two")] },
      { type: "heading", level: 3, content: [text("Three")] },
    ]);
  });

  it("reads unordered and ordered lists as separate blocks", () => {
    expect(parseMarkdown("- a\n* b\n1. c\n2. d")).toEqual([
      { type: "list", ordered: false, items: [[text("a")], [text("b")]] },
      { type: "list", ordered: true, items: [[text("c")], [text("d")]] },
    ]);
  });

  it("joins consecutive lines and splits paragraphs on a blank line", () => {
    expect(parseMarkdown("one\ntwo\n\nthree")).toEqual([
      { type: "paragraph", content: [text("one"), text(" "), text("two")] },
      { type: "paragraph", content: [text("three")] },
    ]);
  });
});
