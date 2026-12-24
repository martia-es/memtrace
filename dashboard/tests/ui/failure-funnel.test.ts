import { mount, RouterLinkStub } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import FailureFunnel from "@/ui/components/assistants/FailureFunnel.vue";

const failure = (traceId: string, stage: "failed" | "reviewed") => ({ traceId, stage, startTime: "2026-12-24T10:00:00Z", input: `q ${traceId}`, reasons: ["error" as const] });

describe("FailureFunnel", () => {
  it("shows the four counts and lists the failures that reached the clicked step", async () => {
    const wrapper = mount(FailureFunnel, {
      props: { experimentId: "exp", nowMs: Date.parse("2026-12-24T12:00:00Z"), funnel: { scanned: 9, truncated: false, counts: { failed: 2, reviewed: 1, in_dataset: 0, fixed: 0 }, items: [failure("a", "failed"), failure("b", "reviewed")] } },
      global: { stubs: { RouterLink: RouterLinkStub } },
    });
    expect(wrapper.get('[data-testid="funnel-failed"]').text()).toContain("2");
    expect(wrapper.text()).not.toContain("q a");
    await wrapper.get('[data-testid="funnel-reviewed"]').trigger("click");
    expect(wrapper.text()).toContain("q b");
    expect(wrapper.text()).not.toContain("q a");
    await wrapper.get('[data-testid="funnel-fixed"]').trigger("click");
    expect(wrapper.findAll("li")).toHaveLength(0);
  });
});
