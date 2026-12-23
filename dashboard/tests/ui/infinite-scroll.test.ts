import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import InfiniteScroll from "@/ui/components/InfiniteScroll.vue";
import { scrollToEnd } from "./scroll";

describe("InfiniteScroll", () => {
  it("asks for more when the end is visible, but not while busy", async () => {
    const wrapper = mount(InfiniteScroll, { props: { busy: false } });
    scrollToEnd();
    expect(wrapper.emitted("more")).toHaveLength(1);
    await wrapper.setProps({ busy: true });
    scrollToEnd();
    expect(wrapper.emitted("more")).toHaveLength(1);
    wrapper.unmount();
  });
});
