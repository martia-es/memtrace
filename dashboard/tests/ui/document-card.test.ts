import { mount } from "@vue/test-utils";
import { Quasar } from "quasar";
import { afterEach, describe, expect, it, vi } from "vitest";
import DocumentCard from "@/ui/components/DocumentCard.vue";
import IoPanel from "@/ui/components/IoPanel.vue";

const global = { plugins: [Quasar] };
const doc = { rank: 1, text: "long text", source: "faq.md", score: 0.3 };

describe("DocumentCard", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows number, source, score and low match", () => {
    const card = mount(DocumentCard, { props: { doc }, global });
    expect(card.text()).toContain("Document 1");
    expect(card.text()).toContain("faq.md");
    expect(card.text()).toContain("0.30");
    expect(card.text()).toContain("Low match");
    expect(card.text()).not.toContain("Show more");
  });

  it("offers Show more only when the text is clipped", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(50);
    const card = mount(DocumentCard, { props: { doc }, global });
    await card.vm.$nextTick();
    await card.get("button").trigger("click");
    expect(card.text()).toContain("Show less");
    expect(card.get("p").classes()).not.toContain("clamp");
  });

  it("replaces the output blocks of IoPanel, one card per document", () => {
    const panel = mount(IoPanel, {
      props: { title: "Output", badge: "output", json: "[]", emptyHint: "", docs: [doc, { ...doc, rank: 2 }], blocks: [{ label: "output", text: "RAW", structured: true, role: "other" as const }] },
      global,
    });
    expect(panel.findAll('[data-testid="document-card"]')).toHaveLength(2);
    expect(panel.text()).not.toContain("RAW");
  });
});
