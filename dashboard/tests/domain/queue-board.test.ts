import { describe, expect, it } from "vitest";
import { columnOf, needsMe } from "@/domain/queue-board";
import { queueResultItem } from "../fakes";

const golden = [{ datasetId: "d", datasetName: "Golden", version: "1.0" }];

describe("columnOf", () => {
  it.each([
    ["to_review", queueResultItem({ status: "pending" })],
    ["to_review", queueResultItem({ status: "pending", needsResolution: true })],
    ["to_review", queueResultItem({ status: "pending", promotedTo: golden })],
    ["decide", queueResultItem({ needsResolution: true })],
    ["ready", queueResultItem()],
    ["reviewed", queueResultItem({ targetType: "run_item", traceId: null, datasetRunId: "r", itemIndex: 0 })],
    ["in_dataset", queueResultItem({ promotedTo: golden })],
    ["unreviewable", queueResultItem({ status: "skipped", promotedTo: golden })],
  ])("%s", (column, row) => expect(columnOf(row)).toBe(column));
});

describe("needsMe", () => {
  it("leaves out what others have to review and what is already finished", () => {
    expect(needsMe(queueResultItem({ status: "pending" }), "me", ["other"])).toBe(false);
    expect(needsMe(queueResultItem({ status: "pending" }), "me", ["me"])).toBe(true);
    expect(needsMe(queueResultItem({ promotedTo: golden }), "me", ["me"])).toBe(false);
    expect(needsMe(queueResultItem(), "me", [])).toBe(true);
  });
});
