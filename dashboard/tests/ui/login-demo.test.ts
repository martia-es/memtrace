import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { Quasar } from "quasar";
import LoginPage from "@/ui/pages/LoginPage.vue";

// The "Try the demo" button only exists in the Docker Compose demo: the API says so with GET /api/v1/demo/login.

let mounted: VueWrapper | undefined;
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  vi.unstubAllGlobals();
});

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => handler(url, init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function show() {
  mounted = mount(LoginPage, { global: { plugins: [Quasar] } });
  await flushPromises();
  return mounted;
}

describe("login page demo button", () => {
  it("is hidden when the server does not offer the demo login", async () => {
    stubFetch(() => Response.json({ enabled: false }));
    const page = await show();
    expect(page.find("[data-testid='demo-login']").exists()).toBe(false);
  });

  it("is hidden when the demo endpoint is missing or fails", async () => {
    stubFetch(() => new Response("nope", { status: 404 }));
    expect((await show()).find("[data-testid='demo-login']").exists()).toBe(false);
  });

  it("is shown when enabled, and clicking it opens the demo session", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    stubFetch((url, init) => {
      calls.push({ url, method: init?.method ?? "GET" });
      return Response.json(init?.method === "POST" ? { ok: true } : { enabled: true });
    });
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const page = await show();
    const button = page.find("[data-testid='demo-login']");
    expect(button.exists()).toBe(true);
    await button.trigger("click");
    await flushPromises();
    expect(calls).toContainEqual({ url: "/api/v1/demo/login", method: "POST" });
    expect(assign).toHaveBeenCalledWith("/");
  });
});

describe("login page", () => {
  it("links to the quickstart guide and marks the trace as an example", async () => {
    stubFetch(() => Response.json({ enabled: false }));
    const page = await show();
    expect(page.find("[data-testid='docs-link']").attributes("href")).toContain("docs-site/library/quickstart.md");
    expect(page.text()).toMatch(/ejemplo|example/i);
  });
});
