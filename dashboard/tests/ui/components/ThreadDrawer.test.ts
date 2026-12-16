import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { computed } from "vue";
import { Quasar } from "quasar";
import { createMemoryHistory, createRouter } from "vue-router";
import { PROMPT_API, CURRENT_EXPERIMENT, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import { FakePromptApi } from "../../fakes-prompts";
import ThreadDrawer from "@/ui/components/ThreadDrawer.vue";
import { FakeTraceApi, conversation, node, traceDetail } from "../../fakes";
import { permissionsOf } from "../../permissions";

let mounted: VueWrapper | undefined;
beforeEach(() => localStorage.clear());
afterEach(() => mounted?.unmount());

const experiment: ExperimentDto = { id: "exp-1", organizationId: "org-1", name: "w", serviceName: "w", myRole: "technical", permissions: permissionsOf("technical"), organizationTheme: EMPTY_THEME };

async function mountDrawer() {
  const api = new FakeTraceApi();
  api.conversationDetail = { ...conversation({ conversationId: "c", turnCount: 1 }), turns: { items: [], nextCursor: null } };
  api.conversationTree = { items: [traceDetail({ roots: [node()] })], nextCursor: null };
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/e/:experimentId/conversations", name: "conversations", component: { template: "<div />" } }] });
  await router.push("/e/exp-1/conversations");
  mounted = mount(ThreadDrawer, {
    props: { kind: "conversation", id: "c" },
    global: { stubs: { teleport: true }, plugins: [[Quasar, {}], router], provide: { [TRACE_API as symbol]: api, [PROMPT_API as symbol]: new FakePromptApi(), [CURRENT_EXPERIMENT as symbol]: computed(() => experiment) } },
  });
  await flushPromises();
  return mounted;
}
const widthOf = (w: VueWrapper) => (w.find("aside").element as HTMLElement).style.width;

describe("ThreadDrawer resizing", () => {
  it("starts at 880px, widens with the arrow keys, remembers it and resets on double click", async () => {
    const w = await mountDrawer();
    expect(widthOf(w)).toBe("880px");
    await w.find('[data-testid="drawer-resize"]').trigger("keydown", { key: "ArrowLeft" });
    expect(widthOf(w)).toBe("920px");
    expect(localStorage.getItem("mt.thread-drawer.width")).toBe("920");
    await w.find('[data-testid="drawer-resize"]').trigger("dblclick");
    expect(widthOf(w)).toBe("880px");
  });

  it("never gets narrower than 560px and restores the saved width", async () => {
    localStorage.setItem("mt.thread-drawer.width", "580");
    const w = await mountDrawer();
    expect(widthOf(w)).toBe("580px");
    await w.find('[data-testid="drawer-resize"]').trigger("keydown", { key: "ArrowRight" });
    expect(widthOf(w)).toBe("560px");
  });
});

describe("ThreadDrawer closing", () => {
  it("closes with the cross, the backdrop and Escape", async () => {
    vi.useFakeTimers();
    try {
      for (const close of [
        (w: Awaited<ReturnType<typeof mountDrawer>>) => w.find('[data-testid="drawer-close"]').trigger("click"),
        (w: Awaited<ReturnType<typeof mountDrawer>>) => w.find('[data-testid="drawer-backdrop"]').trigger("click"),
        async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
      ]) {
        const w = await mountDrawer();
        await close(w);
        expect(w.emitted("close")).toBeUndefined(); // primero se anima la salida
        expect(w.find('[data-testid="thread-drawer"]').classes()).toContain("closing");
        vi.advanceTimersByTime(200);
        expect(w.emitted("close")).toHaveLength(1);
        w.unmount();
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
