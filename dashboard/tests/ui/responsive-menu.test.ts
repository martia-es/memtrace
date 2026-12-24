import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { Dark, Notify, Quasar } from "quasar";
import { createMemoryHistory, createRouter } from "vue-router";
import { EMPTY_THEME } from "@/application/identity-api";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import MainLayout from "@/ui/layouts/MainLayout.vue";
import { FakeIdentityApi, FakeTraceApi } from "../fakes";
import { permissionsOf } from "../permissions";

// Vista compacta (<900px): el menú lateral se oculta del todo y se abre superpuesto (docs/ui-conventions.md)

const realMatchMedia = window.matchMedia;
let mounted: VueWrapper | undefined;
afterEach(() => {
  mounted?.unmount();
  document.body.innerHTML = "";
  window.matchMedia = realMatchMedia;
});

function setViewport(compact: boolean) {
  window.matchMedia = ((query: string) => ({ matches: compact, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null })) as typeof window.matchMedia;
}

async function openLayout(compact: boolean, identity: FakeIdentityApi = new FakeIdentityApi()) {
  setViewport(compact);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/start", name: "start", meta: { title: "Start", framed: true }, component: { template: "<div />" } },
      ...["conversations", "sandboxes", "overview-patterns", "overview-reports", "alerts", "security", "annotation-queues", "prompts", "datasets", "runs", "trends"].map((name) => ({ path: `/e/:experimentId/${name}`, name, meta: { section: name, title: name, framed: true }, component: { template: "<div />" } })),
      ...["assistants", "model-pricing"].map((name) => ({ path: `/${name}`, name, meta: { section: name, title: name, framed: true }, component: { template: "<div />" } })),
      { path: "/e/:experimentId/overview-catalog", name: "overview-catalog", meta: { section: "catalog", title: "Data catalog", framed: true }, component: { template: "<div />" } },
      { path: "/", name: "home", component: { template: "<div />" } },
      { path: "/e/:experimentId/overview", name: "overview", meta: { section: "overview", title: "Overview", framed: true }, component: { template: "<div />" } },
      { path: "/e/:experimentId/other", name: "other", meta: { section: "other", title: "Other", framed: true }, component: { template: "<div />" } },
    ],
  });
  // como en la app real, el layout se monta antes de resolver la ruta con experimento
  await router.push("/");
  await router.isReady();
  mounted = mount(MainLayout, {
    attachTo: document.body,
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: new FakeTraceApi(), [IDENTITY_API as symbol]: identity }, stubs: { teleport: true } },
  });
  await flushPromises();
  await router.push("/e/exp-1/overview");
  await flushPromises();
  return router;
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid='${id}']`);

describe("menú en vista compacta", () => {
  it("en escritorio no hay botón de hamburguesa ni fondo atenuado", async () => {
    await openLayout(false);
    expect(q("menu-open")).toBeNull();
    expect(q("sidebar")?.classList.contains("compact")).toBe(false);
  });

  it("en compacto el menú está oculto (inert) y la hamburguesa lo abre con fondo atenuado", async () => {
    await openLayout(true);
    expect(q("sidebar")?.classList.contains("compact")).toBe(true);
    expect(q("sidebar")?.hasAttribute("inert")).toBe(true);
    expect(q("menu-backdrop")).toBeNull();
    q("menu-open")!.click();
    await flushPromises();
    expect(q("sidebar")?.classList.contains("open")).toBe(true);
    expect(q("sidebar")?.hasAttribute("inert")).toBe(false);
    expect(q("menu-backdrop")).not.toBeNull();
  });

  it("se cierra al tocar el fondo, con Esc, con la X y al cambiar de página", async () => {
    const router = await openLayout(true);
    const open = async () => { q("menu-open")!.click(); await flushPromises(); };
    await open();
    q("menu-backdrop")!.click();
    await flushPromises();
    expect(q("sidebar")?.classList.contains("open")).toBe(false);
    await open();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flushPromises();
    expect(q("sidebar")?.classList.contains("open")).toBe(false);
    await open();
    q("menu-close")!.click();
    await flushPromises();
    expect(q("sidebar")?.classList.contains("open")).toBe(false);
    await open();
    await router.push("/e/exp-1/other");
    await flushPromises();
    expect(q("sidebar")?.classList.contains("open")).toBe(false);
  });

  it("Security monitor cuelga de Watch y Evaluations ya no tiene Red team (es un tipo de run)", async () => {
    class TechnicalIdentity extends FakeIdentityApi {
      async listExperiments(): ReturnType<FakeIdentityApi["listExperiments"]> {
        return [{ id: "exp-1", organizationId: "org-1", name: "exp", serviceName: "svc", myRole: "technical", permissions: permissionsOf("technical"), organizationTheme: EMPTY_THEME }] as Awaited<ReturnType<FakeIdentityApi["listExperiments"]>>;
      }
    }
    const router = await openLayout(false, new TechnicalIdentity());
    const nav = () => document.body.querySelector("nav")!;
    expect(q("nav-security")?.textContent).toContain("Security monitor");
    await router.push("/e/exp-1/datasets");
    await flushPromises();
    expect(nav().querySelector("[aria-label='Evaluations']")?.textContent).not.toContain("Red team");
  });

  it("Data catalog cuelga de Analytics y queda marcado al abrirlo", async () => {
    class TechnicalIdentity extends FakeIdentityApi {
      async listExperiments(): ReturnType<FakeIdentityApi["listExperiments"]> {
        return [{ id: "exp-1", organizationId: "org-1", name: "exp", serviceName: "svc", myRole: "technical", permissions: permissionsOf("technical"), organizationTheme: EMPTY_THEME }] as Awaited<ReturnType<FakeIdentityApi["listExperiments"]>>;
      }
    }
    const router = await openLayout(false, new TechnicalIdentity());
    await router.push("/e/exp-1/overview-catalog");
    await flushPromises();
    const current = document.body.querySelector("nav [aria-current='page']");
    expect(current?.textContent?.trim()).toBe("Data catalog");
  });
});

describe("tour de bienvenida", () => {
  class NewUser extends FakeIdentityApi {
    async getMe(): ReturnType<FakeIdentityApi["getMe"]> {
      return { id: "u-1", email: "new@x.io", name: "New", image: null } as unknown as Awaited<ReturnType<FakeIdentityApi["getMe"]>>;
    }
    async listExperiments(): ReturnType<FakeIdentityApi["listExperiments"]> {
      return [{ id: "exp-1", organizationId: "org-1", name: "exp", serviceName: "svc", myRole: "technical", permissions: permissionsOf("technical"), organizationTheme: EMPTY_THEME }] as Awaited<ReturnType<FakeIdentityApi["listExperiments"]>>;
    }
  }
  afterEach(() => localStorage.removeItem("memtrace:tourSeen:new@x.io"));

  it("se abre la primera vez, navega a cada parada y al saltarlo no vuelve solo", async () => {
    const router = await openLayout(false, new NewUser());
    expect(q("tour")).not.toBeNull();
    const first = router.currentRoute.value.name;
    q("tour-next")!.click();
    await flushPromises();
    expect(router.currentRoute.value.name).not.toBe(first);
    q("tour-skip")!.click();
    await flushPromises();
    expect(q("tour")).toBeNull();
    expect(localStorage.getItem("memtrace:tourSeen:new@x.io")).toBe("1");
    mounted!.unmount();
    document.body.innerHTML = "";
    await openLayout(false, new NewUser());
    expect(q("tour")).toBeNull();
  });
});
