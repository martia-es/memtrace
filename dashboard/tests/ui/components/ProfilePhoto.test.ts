import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import UserMenu from "@/ui/components/UserMenu.vue";
import { IDENTITY_API } from "@/dependency-container";

const user = (image: string | null) => ({ id: "u1", email: "ana@example.com", name: "Ana", image });

function render(image: string | null) {
  const api = { getMe: vi.fn(async () => user(image)) };
  return mount(UserMenu, { props: { collapsed: false }, global: { provide: { [IDENTITY_API as symbol]: api } }, attachTo: document.body });
}

afterEach(() => (document.body.innerHTML = ""));

describe("profile photo reminder", () => {
  it("appears on load when there is no photo, and can be postponed", async () => {
    render(null);
    await flushPromises();
    expect(document.querySelector('[data-testid="profile-photo"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-testid="photo-later"]')!.click();
    await flushPromises();
    expect(document.querySelector('[data-testid="profile-photo"]')).toBeNull();
  });

  it("does not appear when there is a photo", async () => {
    render("https://example.com/a.jpg");
    await flushPromises();
    expect(document.querySelector('[data-testid="profile-photo"]')).toBeNull();
  });
});
