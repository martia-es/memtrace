import { mount } from "@vue/test-utils";
import { Quasar } from "quasar";
import { describe, expect, it } from "vitest";
import { harnessFieldJson } from "@/domain/harness-view";
import SpanHarnessFields from "@/ui/components/SpanHarnessFields.vue";

const global = { plugins: [Quasar] };
const node = {
  attributes: {
    "gen_ai.system": "openai",
    "pydantic_ai.all_messages": '[{"role":"user"}]',
    "agent_name": "agent",
    "logfire.msg": "agent run",
  },
  children: [],
} as never;

describe("SpanHarnessFields", () => {
  it("starts closed with a count and hides the core attributes", () => {
    const w = mount(SpanHarnessFields, { props: { node }, global });
    expect(w.text()).toContain("3 groups · 3 fields");
    expect(w.find('[data-testid="harness-field-group"]').exists()).toBe(false);
  });

  it("opens each group on its own and formats JSON values", async () => {
    const w = mount(SpanHarnessFields, { props: { node }, global });
    await w.get('[data-testid="harness-fields-toggle"]').trigger("click");
    expect(w.findAll('[data-testid="harness-field-group"]')).toHaveLength(3);
    expect(w.find("pre").exists()).toBe(false);
    await w.get('[data-testid="harness-group-toggle-pydantic_ai"]').trigger("click");
    expect(w.get("pre").text()).toContain('"role": "user"');
    expect(w.text()).not.toContain("agent run");
  });

  it("is empty when there is nothing besides the core", () => {
    const w = mount(SpanHarnessFields, { props: { node: { attributes: { "gen_ai.system": "x" }, children: [] } as never }, global });
    expect(w.find('[data-testid="span-harness-fields"]').exists()).toBe(false);
  });
});

describe("harnessFieldJson", () => {
  it("parses objects and lists only", () => {
    expect(harnessFieldJson('{"a":1}')).toEqual({ a: 1 });
    expect(harnessFieldJson("[1]")).toEqual([1]);
    expect(harnessFieldJson("plain")).toBeNull();
    expect(harnessFieldJson("{broken")).toBeNull();
  });
});
