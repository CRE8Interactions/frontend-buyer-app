import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({
  getFlexPack: vi.fn(),
  getPackage: vi.fn(),
  getAccessPassTemplate: vi.fn(),
  getOrganizationStorefront: vi.fn(),
  getEventByShortCode: vi.fn(),
}));

import {
  getOrganizationStorefront,
  getPackage,
} from "@/lib/api";
import { rememberCheckoutOrgSlug } from "@/lib/orgBrandingCache";
import { resolveCheckoutBranding } from "@/lib/fetchCheckoutBranding";

function mockSessionStorage() {
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  vi.stubGlobal("sessionStorage", sessionStorage);
  vi.stubGlobal("window", { sessionStorage } as Window & typeof globalThis);
}

describe("resolveCheckoutBranding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSessionStorage();
  });

  it("loads branding from storefront when session stores org slug for a venue checkout", async () => {
    rememberCheckoutOrgSlug("niagara-icedogs");
    vi.mocked(getOrganizationStorefront).mockResolvedValue({
      data: {
        organization: {
          name: "Niagara IceDogs",
          slug: "niagara-icedogs",
          branding: { primaryColor: "#c8102e" },
        },
      },
    } as never);

    const hit = await resolveCheckoutBranding({
      flex_pack: {},
    });

    expect(getOrganizationStorefront).toHaveBeenCalledWith("niagara-icedogs");
    expect(hit?.primaryColor).toBe("#c8102e");
    expect(getPackage).not.toHaveBeenCalled();
  });
});