import { describe, expect, it } from "vitest";
import { boardQueryBody, customMetricDefinitionBody } from "@/adapters/inbound/http/schemas";

const board = { source: "conversations", columnBy: "status", fields: ["duration", "cost"] };
const base = { metric: "count", stepTypes: [] };

describe("board chart definition", () => {
  it("accepts a board without steps", () => {
    expect(customMetricDefinitionBody.safeParse({ ...base, chartType: "board", board }).success).toBe(true);
  });
  it("rejects a board without setup and a bar chart without steps", () => {
    expect(customMetricDefinitionBody.safeParse({ ...base, chartType: "board" }).success).toBe(false);
    expect(customMetricDefinitionBody.safeParse({ ...base, chartType: "bar" }).success).toBe(false);
  });
  it("only accepts known column fields or an attribute", () => {
    const query = (columnBy: string) => boardQueryBody.safeParse({ board: { ...board, columnBy }, stepTypes: [], filters: [] }).success;
    expect(query("attribute:env")).toBe(true);
    expect(query("attribute:")).toBe(false);
    expect(query("Duration; DROP")).toBe(false);
  });
});
