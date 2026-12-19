import { describe, expect, it } from "vitest";
import { createDatasetBody, datasetFolderBody, updateDatasetBody } from "@/adapters/inbound/http/schemas";

describe("dataset category schemas", () => {
  it("accepts a known category, no category, or null on create", () => {
    expect(createDatasetBody.parse({ name: "a", category: "security" }).category).toBe("security");
    expect(createDatasetBody.parse({ name: "a" }).category).toBeUndefined();
    expect(createDatasetBody.parse({ name: "a", category: null }).category).toBeNull();
  });

  it("rejects an unknown category", () => {
    expect(() => createDatasetBody.parse({ name: "a", category: "nope" })).toThrow();
    expect(() => updateDatasetBody.parse({ category: "nope" })).toThrow();
  });

  it("accepts category (null clears it), name and folder on PATCH, needs at least one and rejects unknown fields", () => {
    expect(updateDatasetBody.parse({ category: null }).category).toBeNull();
    expect(updateDatasetBody.parse({ name: "  renamed  " }).name).toBe("renamed");
    expect(updateDatasetBody.parse({ folderId: null }).folderId).toBeNull();
    expect(updateDatasetBody.parse({ folderId: "0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d" }).folderId).toBe("0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d");
    expect(updateDatasetBody.parse({ category: "functional", name: "x" })).toEqual({ category: "functional", name: "x" });
    expect(() => updateDatasetBody.parse({})).toThrow();
    expect(() => updateDatasetBody.parse({ name: "  " })).toThrow();
    expect(() => updateDatasetBody.parse({ folderId: "not-a-uuid" })).toThrow();
    expect(() => updateDatasetBody.parse({ category: "functional", other: 1 })).toThrow();
  });

  it("folders only have a name, 1 to 100 characters", () => {
    expect(datasetFolderBody.parse({ name: " Weather " }).name).toBe("Weather");
    expect(() => datasetFolderBody.parse({ name: "" })).toThrow();
    expect(() => datasetFolderBody.parse({ name: "x".repeat(101) })).toThrow();
    expect(() => datasetFolderBody.parse({ name: "a", extra: 1 })).toThrow();
  });
});
