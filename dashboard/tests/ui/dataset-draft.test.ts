import { describe, expect, it } from "vitest";
import { blankRow, buildCommit, detectCsvDelimiter, findDuplicates, guessColumns, itemsFromCsv, itemsFromGrid, itemsFromJsonl, normalizeInput, textSimilarity, xlsxCellText, nextVersionLabel, parseClipboardGrid, pasteGrid, rowProblem, rowState, rowsFromItems, summarize } from "@/ui/dataset-draft";
import { datasetItemDto } from "../fakes";

const base = () => rowsFromItems([datasetItemDto({ id: "a", input: "2+2?", expectedOutput: "4" }), datasetItemDto({ id: "b", input: { q: 1 }, expectedOutput: null })]);

describe("dataset draft (ADR-041)", () => {
  it("starts clean with a trailing blank row", () => {
    const rows = base();
    expect(rows.map(rowState)).toEqual(["clean", "clean", "empty"]);
    expect(summarize(rows)).toEqual({ added: 0, edited: 0, removed: 0, problems: 0 });
  });

  it("collects adds, edits and removals into one commit with only changed fields", () => {
    const rows = base();
    rows[0]!.expected = "four";
    rows[1]!.removed = true;
    rows[2]!.input = "new question";
    const body = buildCommit(rows);
    expect(body.update).toEqual([{ id: "a", expectedOutput: "four" }]);
    expect(body.remove).toEqual(["b"]);
    expect(body.add).toEqual([{ input: "new question", expectedOutput: null, metadata: null }]);
  });

  it("predicts the version like the server: structural → major, edits only → minor", () => {
    const rows = base();
    rows[0]!.input = "edited";
    expect(nextVersionLabel({ major: 2, minor: 1 }, summarize(rows))).toBe("v2.2");
    rows[2]!.input = "added";
    expect(nextVersionLabel({ major: 2, minor: 1 }, summarize(rows))).toBe("v3.0");
  });

  it("an edit reverted by hand is not a change", () => {
    const rows = base();
    rows[0]!.input = "x";
    rows[0]!.input = "2+2?";
    expect(rowState(rows[0]!)).toBe("clean");
  });

  it("flags rows that cannot be published", () => {
    const row = blankRow({ expected: "only an answer" });
    expect(rowProblem(row)).toBe("Input is required");
    expect(rowProblem(blankRow({ input: "q", metadata: "[1]" }))).toBe("Metadata must be a JSON object");
  });

  it("keeps plain numbers as text but parses JSON objects", () => {
    const rows = base();
    rows[2]!.input = '{"city":"Madrid"}';
    rows[2]!.expected = "42";
    expect(buildCommit(rows).add).toEqual([{ input: { city: "Madrid" }, expectedOutput: "42", metadata: null }]);
  });

  it("parses Excel clipboard text, including quoted cells with line breaks", () => {
    expect(parseClipboardGrid('q1\ta1\n"multi\nline"\t"say ""hi"""\n')).toEqual([["q1", "a1"], ["multi\nline", 'say "hi"']]);
  });

  it("pastes a grid over existing rows and appends new ones, ending with a blank row", () => {
    const out = pasteGrid(base(), 1, 0, [["x", "y"], ["p", "q"], ["r", "s"]]);
    expect(out.slice(0, 5).map((r) => [r.input, r.expected])).toEqual([["2+2?", "4"], ["x", "y"], ["p", "q"], ["r", "s"], ["", ""]]);
    expect(rowState(out[out.length - 1]!)).toBe("empty");
    expect(rowState(out[1]!)).toBe("modified");
  });
});

describe("csv import", () => {
  it("reads input / expected_output by header name, in any column order", () => {
    const { add, skipped } = itemsFromCsv("expected_output,input\n4,2+2?\n,solo input\n");
    expect(add).toEqual([
      { input: "2+2?", expectedOutput: "4", metadata: null },
      { input: "solo input", expectedOutput: null, metadata: null },
    ]);
    expect(skipped).toBe(0);
  });

  it("falls back to column order without a header and understands ; from Excel", () => {
    expect(detectCsvDelimiter("a;b")).toBe(";");
    const { add } = itemsFromCsv("¿Tiempo en Almería?;Soleado, 24 grados\n");
    expect(add).toEqual([{ input: "¿Tiempo en Almería?", expectedOutput: "Soleado, 24 grados", metadata: null }]);
  });

  it("keeps quoted commas and newlines, and counts rows without input as skipped", () => {
    const { add, skipped } = itemsFromCsv('input,expected\n"a, b","line1\nline2"\n,orphan\n');
    expect(add).toEqual([{ input: "a, b", expectedOutput: "line1\nline2", metadata: null }]);
    expect(skipped).toBe(1);
  });
});


describe("importing items (M3)", () => {
  it("reads a .jsonl with input, expected output and metadata and skips broken lines", () => {
    const text = [
      '{"input":"2+2?","expected_output":"4","metadata":{"topic":"math"}}',
      '{"input":{"q":1},"expected":"one"}',
      '"just a question"',
      "not json",
      '{"expected_output":"no input"}',
      "",
      '{"input":"  "}',
    ].join("\n");
    const { add, skipped } = itemsFromJsonl(text);
    expect(add).toEqual([
      { input: "2+2?", expectedOutput: "4", metadata: { topic: "math" } },
      { input: { q: 1 }, expectedOutput: "one", metadata: null },
      { input: "just a question", expectedOutput: null, metadata: null },
    ]);
    expect(skipped).toBe(3);
  });

  it("uses the header of a grid (also an Excel sheet) to find input, expected and metadata", () => {
    const grid = [["id", "Input", "Expected Output", "metadata"], ["1", "hola", "adiós", '{"a":1}'], ["2", "", "x", ""], ["3", "q", "", "not json"]];
    expect(guessColumns(grid)).toMatchObject({ hasHeader: true, input: 1, expected: 2, metadata: 3 });
    const { add, skipped } = itemsFromGrid(grid);
    expect(add).toEqual([
      { input: "hola", expectedOutput: "adiós", metadata: { a: 1 } },
      { input: "q", expectedOutput: null, metadata: null },
    ]);
    expect(skipped).toBe(1);
  });

  it("without a header the first column is the input and the second the expected output", () => {
    expect(itemsFromGrid([["a", "b"], ["c", "d"]]).add).toHaveLength(2);
    expect(itemsFromCsv("a,b\nc,d").add[0]).toMatchObject({ input: "a", expectedOutput: "b" });
  });

  it("turns Excel cells into text", () => {
    expect(xlsxCellText(42)).toBe("42");
    expect(xlsxCellText(null)).toBe("");
    expect(xlsxCellText(new Date("2026-12-19T10:00:00Z"))).toBe("2026-12-19T10:00:00.000Z");
  });

  it("normalizes case and spaces", () => {
    expect(normalizeInput("  What IS   this? ")).toBe("what is this?");
    expect(textSimilarity("abc", "abc")).toBe(1);
    expect(textSimilarity("a", "b")).toBe(0);
  });

  it("flags exact and near-identical inputs against the dataset and against earlier rows of the file", () => {
    const existing = ["What is the weather in Madrid tomorrow?", "Will it rain in Bilbao this weekend?"];
    const incoming = [
      "WEATHER in madrid tomorrow",
      "what is the weather in  madrid tomorrow?",
      "What is the weather in Madrid tomorrow??",
      "Do I need an umbrella in Valencia today?",
      "Do I need an umbrella in Valencia today?",
    ];
    const result = findDuplicates(incoming, existing);
    expect(result[0]).toBeNull();
    expect(result[1]).toMatchObject({ kind: "exact", source: "dataset", index: 0 });
    expect(result[2]).toMatchObject({ kind: "near", source: "dataset", index: 0 });
    expect(result[3]).toBeNull();
    expect(result[4]).toMatchObject({ kind: "exact", source: "file", index: 3 });
  });

  it("compares non-text inputs as JSON", () => {
    expect(findDuplicates([{ q: 1 }], [{ q: 1 }])[0]).toMatchObject({ kind: "exact" });
  });
});
