import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { Notify, Quasar } from "quasar";
import { IDENTITY_API } from "@/dependency-container";
import OrganizationIdentity from "@/ui/components/admin/OrganizationIdentity.vue";
import { FakeIdentityApi } from "../../fakes";

let mounted: VueWrapper | undefined;
afterEach(() => mounted?.unmount());

async function render() {
  mounted = mount(OrganizationIdentity, {
    props: { organization: { id: "org-1", name: "Acme" } as never, experiments: [] },
    global: { plugins: [[Quasar, { plugins: { Notify } }]], provide: { [IDENTITY_API as symbol]: new FakeIdentityApi() } },
  });
  await flushPromises();
  return mounted;
}

describe("OrganizationIdentity", () => {
  it("changes the help on where to find the group ID with the provider", async () => {
    const view = await render();
    expect(view.get('[data-testid="where-help"]').text()).toContain("Object ID");
    await view.get('[data-testid="provider-okta"]').trigger("click");
    expect(view.get('[data-testid="where-help"]').text()).toContain("group name");
  });

  it("keeps SCIM on its own tab", async () => {
    const view = await render();
    expect(view.find('[data-testid="scim-url"]').exists()).toBe(false);
    await view.get('[data-testid="identity-tab-scim"]').trigger("click");
    expect(view.get('[data-testid="scim-url"]').text()).toContain("/api/scim/v2");
    expect(view.find('[data-testid="mapping-group"]').exists()).toBe(false);
  });
});
