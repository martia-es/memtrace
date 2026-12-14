import { describe, expect, it } from "vitest";
import { router } from "@/ui/router";

describe("old Charts links", () => {
  it("land on Reports keeping the query", () => {
    const route = router.options.routes.find((r) => r.path === "/e/:experimentId")!.children!.find((r) => r.path === "overview/charts")!;
    const redirect = route.redirect as (to: unknown) => unknown;
    expect(redirect({ params: { experimentId: "e1" }, query: { range: "7d" } })).toEqual({ name: "overview-reports", params: { experimentId: "e1" }, query: { range: "7d" } });
  });
});
