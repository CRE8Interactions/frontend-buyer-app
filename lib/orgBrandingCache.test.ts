import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cacheEventBranding,
  cachedBrandingForCheckout,
  rememberCheckoutEventRoute,
} from "@/lib/orgBrandingCache";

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
  return store;
}

describe("orgBrandingCache", () => {
  beforeEach(() => {
    mockSessionStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("indexes branding by organization uuid on the cart", () => {
    cacheEventBranding(
      { seoUrl: "niagara-game", shortCode: "Ab12Cd34" },
      {
        name: "Niagara IceDogs",
        slug: "niagara-icedogs",
        uuid: "001ba6b5-0595-4133-8ec9-1fa29df4154c",
        branding: { primaryColor: "#c8102e" },
      },
    );

    const fromCart = cachedBrandingForCheckout({
      organizationUUID: "001ba6b5-0595-4133-8ec9-1fa29df4154c",
      event: {},
    });
    expect(fromCart?.primaryColor).toBe("#c8102e");
  });

  it("uses remembered checkout route when cart event omits slug and code", () => {
    cacheEventBranding(
      { seoUrl: "niagara-game", shortCode: "Ab12Cd34" },
      {
        name: "Niagara IceDogs",
        branding: { primaryColor: "#c8102e" },
      },
    );
    rememberCheckoutEventRoute("niagara-game", "Ab12Cd34");

    const hit = cachedBrandingForCheckout({
      event: {},
    });
    expect(hit?.primaryColor).toBe("#c8102e");
  });
});