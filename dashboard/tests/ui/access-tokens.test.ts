/** Pantalla de tokens de acceso (ADR-110): crear muestra el comando una sola vez, revocar quita el token. */
import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, Quasar } from "quasar";
import { describe, expect, it } from "vitest";
import { IDENTITY_API } from "@/dependency-container";
import type { AccessTokenDto } from "@/application/identity-api";
import AccessTokens from "@/ui/components/admin/AccessTokens.vue";
import { FakeIdentityApi } from "../fakes";

class TokensApi extends FakeIdentityApi {
  items: AccessTokenDto[] = [];
  created: Array<{ name: string; days: number }> = [];
  override async listAccessTokens() {
    return this.items;
  }
  override async createAccessToken(name: string, days: number) {
    this.created.push({ name, days });
    const token: AccessTokenDto = { id: "t1", name, tokenPrefix: "mt_pat_abcd", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-04-01T00:00:00.000Z", lastUsedAt: null };
    this.items = [token];
    return { ...token, plaintext: "mt_pat_abcdSECRET" };
  }
  override async revokeAccessToken(id: string) {
    this.items = this.items.filter((t) => t.id !== id);
  }
}

async function setup(api: TokensApi) {
  const wrapper = mount(AccessTokens, { global: { plugins: [[Quasar, { plugins: { Dark, Notify } }]], provide: { [IDENTITY_API as symbol]: api } } });
  await flushPromises();
  return wrapper;
}

describe("AccessTokens", () => {
  it("shows an empty state and keeps Create disabled until there is a name", async () => {
    const wrapper = await setup(new TokensApi());
    expect(wrapper.text()).toContain("No access tokens yet.");
    expect(wrapper.get('[data-testid="token-create"]').attributes("disabled")).toBeDefined();
  });

  it("creates a token, shows the connect command once and lists the token without its value", async () => {
    const api = new TokensApi();
    const wrapper = await setup(api);
    await wrapper.get('[data-testid="token-name"]').setValue("My laptop");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(api.created).toEqual([{ name: "My laptop", days: 90 }]);
    const revealed = wrapper.get('[data-testid="token-revealed"]').text();
    expect(revealed).toContain("claude mcp add --transport http memtrace");
    expect(revealed).toContain("/api/mcp");
    expect(revealed).toContain("Bearer mt_pat_abcdSECRET");
    expect(wrapper.get('[data-testid="token-t1"]').text()).not.toContain("SECRET");

    await wrapper.get(".dismiss").trigger("click");
    expect(wrapper.find('[data-testid="token-revealed"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("SECRET");
  });

  it("revokes a token", async () => {
    const api = new TokensApi();
    api.items = [{ id: "t1", name: "Laptop", tokenPrefix: "mt_pat_abcd", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-04-01T00:00:00.000Z", lastUsedAt: null }];
    const wrapper = await setup(api);
    await wrapper.get('[data-testid="token-t1"] button').trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("No access tokens yet.");
  });
});
