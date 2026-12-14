import { describe, expect, it } from "vitest";
import { breakdownRows, customMetricChartOption } from "@/ui/custom-metric-chart-option";

const points = [{ label: "a", value: 3 }, { label: "b", value: 1 }];

describe("report charts", () => {
  it("gives percentages only to metrics that can be added up", () => {
    expect(breakdownRows(points, "count", false).map((r) => r.share)).toEqual(["75%", "25%"]);
    expect(breakdownRows(points, "error_rate", false).map((r) => r.share)).toEqual(["", ""]);
  });

  it("puts the total inside the donut in a report and leaves the builder as it was", () => {
    const result = { points, timeseries: [] };
    expect(customMetricChartOption(result, "pie", false, "count", true)).toMatchObject({ title: { text: "4" }, series: [{ label: { show: false } }] });
    expect(customMetricChartOption(result, "pie", false, "count")).not.toHaveProperty("title");
  });
});
