import { describe, expect, it } from "vitest";
import { setMetricReportLayoutBody } from "@/adapters/inbound/http/schemas";
import { chartBlocksInOrder, emptyReportLayout, pruneMissingCharts, type ReportLayout } from "@/domain/metric-report";

const id = "00000000-0000-4000-8000-000000000001";
const gone = "00000000-0000-4000-8000-000000000002";
const layout: ReportLayout = {
  tabs: [
    {
      id: "t",
      title: "",
      sections: [
        {
          id: "s",
          title: null,
          blocks: [
            { id: "low", type: "chart", customMetricId: id, x: 0, y: 4, w: 6, h: 4 },
            { id: "text", type: "text", markdown: "hi", x: 0, y: 0, w: 12, h: 2 },
            { id: "top", type: "kpi", customMetricId: gone, x: 0, y: 2, w: 3, h: 2 },
          ],
        },
      ],
    },
  ],
};

describe("report layout", () => {
  it("lists chart blocks in reading order, without text", () => {
    expect(chartBlocksInOrder(layout).map((b) => b.id)).toEqual(["top", "low"]);
  });

  it("drops the blocks of deleted charts and keeps the text", () => {
    expect(pruneMissingCharts(layout, new Set([id])).tabs[0]!.sections[0]!.blocks.map((b) => b.id)).toEqual(["low", "text"]);
  });

  it("accepts a valid document and rejects too long texts or unknown block types", () => {
    expect(setMetricReportLayoutBody.safeParse({ layout }).success).toBe(true);
    expect(setMetricReportLayoutBody.safeParse({ layout: emptyReportLayout() }).success).toBe(true);
    const withBlock = (block: object) => ({ layout: { tabs: [{ id: "t", title: "", sections: [{ id: "s", title: null, blocks: [block] }] }] } });
    const position = { id: "b", x: 0, y: 0, w: 6, h: 2 };
    expect(setMetricReportLayoutBody.safeParse(withBlock({ ...position, type: "text", markdown: "a".repeat(5001) })).success).toBe(false);
    expect(setMetricReportLayoutBody.safeParse(withBlock({ ...position, type: "html", html: "<b/>" })).success).toBe(false);
  });
});
