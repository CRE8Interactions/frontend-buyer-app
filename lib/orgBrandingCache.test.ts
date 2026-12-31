import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cacheEventBranding,
  cachedBrandingForCheckout,
  rememberCheckoutEventRoute,
  rememberCheckoutOrgSlug,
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

  it("resolves branding from flex_pack organization slug on the order", () => {
    cacheEventBranding(null, {
      name: "Niagara IceDogs",
      slug: "niagara-icedogs",
      branding: { primaryColor: "#c8102e" },
    });

    const hit = cachedBrandingForCheckout({
      flex_pack: {
        organization: { slug: "niagara-icedogs", name: "Niagara IceDogs" },
      },
    });
    expect(hit?.primaryColor).toBe("#c8102e");
  });

  it("uses remembered flex-pack return path when the order omits org branding", () => {
    cacheEventBranding(null, {
      name: "Niagara IceDogs",
      slug: "niagara-icedogs",
      branding: { primaryColor: "#c8102e" },
    });
    sessionStorage.setItem(
      "bt:checkoutFlexPack",
      "/niagara-icedogs/flex-pack/wendys-family-4/",
    );

    const hit = cachedBrandingForCheckout({ flex_pack: {} });
    expect(hit?.primaryColor).toBe("#c8102e");
  });

  it("uses stored checkout org slug when return path is under /venue/", () => {
    cacheEventBranding(null, {
      name: "Niagara IceDogs",
      slug: "niagara-icedogs",
      branding: { primaryColor: "#c8102e" },
    });
    sessionStorage.setItem(
      "bt:checkoutFlexPack",
      "/venue/meridian-centre/flex-pack/wendys-family-4/",
    );
    rememberCheckoutOrgSlug("niagara-icedogs");

    const hit = cachedBrandingForCheckout({ flex_pack: {} });
    expect(hit?.primaryColor).toBe("#c8102e");
  });

  it("does not use last cached org when cart slug branding was never seeded", () => {
    cacheEventBranding(null, {
      name: "Buffalo Bulls",
      slug: "buffalo-bulls",
      branding: { primaryColor: "#005bbb", logo: { url: "/bulls.png" } },
    });

    const hit = cachedBrandingForCheckout({
      flex_pack: {
        organization: { slug: "niagara-icedogs", name: "Niagara IceDogs" },
      },
    });

    expect(hit).toBeNull();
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