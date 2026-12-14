import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "@/domain/markdown";
import { addBlock, blockHeight, isBlank, moveBlock, newSection, showsTabBar, type ReportLayout } from "@/domain/report-layout";

const layout = (): ReportLayout => ({ tabs: [{ id: "t", title: "", sections: [{ id: "a", title: null, blocks: [] }] }] });

describe("report layout", () => {
  it("is blank and hides the tab bar until something is added", () => {
    const l = layout();
    expect(isBlank(l)).toBe(true);
    expect(showsTabBar(l)).toBe(false);
    l.tabs[0]!.title = "Overview";
    expect(showsTabBar(l)).toBe(true);
    expect(isBlank(l)).toBe(false);
  });

  it("knows the pixel height of a block", () => {
    expect([blockHeight(1), blockHeight(6)]).toEqual([48, 348]);
  });

  it("puts KPIs in a row and charts two by two", () => {
    const [section] = layout().tabs[0]!.sections;
    for (const kind of ["kpi", "kpi", "chart", "chart"] as const) addBlock(section!, kind, { customMetricId: "m" });
    expect(section!.blocks.map((b) => [b.x, b.y])).toEqual([[0, 0], [3, 0], [0, 3], [6, 3]]);
  });

  it("stacks new blocks and moves them to another section", () => {
    const l = layout();
    const [first] = l.tabs[0]!.sections;
    addBlock(first!, "kpi", { customMetricId: "m" });
    addBlock(first!, "text", { markdown: "hi" });
    expect(first!.blocks.map((b) => [b.type, b.y, b.w])).toEqual([["kpi", 0, 3], ["text", 3, 12]]);
    const second = newSection("More");
    l.tabs[0]!.sections.push(second);
    moveBlock(l, first!.blocks[1]!.id, second.id);
    expect(first!.blocks).toHaveLength(1);
    expect(second.blocks[0]).toMatchObject({ type: "text", y: 0 });
  });
});

describe("basic markdown", () => {
  it("parses headings, lists and paragraphs", () => {
    expect(parseMarkdown("# Title\n\n- one\n- two\n\nfirst\nsecond").map((b) => b.type)).toEqual(["heading", "list", "paragraph"]);
  });

  it("only links to safe addresses and keeps HTML as text", () => {
    expect(parseInline("[ok](https://a.dev)")[0]).toMatchObject({ type: "link", href: "https://a.dev" });
    expect(parseInline("[bad](javascript:alert(1))").some((p) => p.type === "link")).toBe(false);
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([{ type: "text", text: "<img src=x onerror=alert(1)>" }]);
  });

  it("does not read underscores inside names as italics", () => {
    expect(parseInline("get_air_quality")).toEqual([{ type: "text", text: "get_air_quality" }]);
  });
});
