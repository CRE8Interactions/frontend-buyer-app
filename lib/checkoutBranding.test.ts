import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECKOUT_PLATFORM_ACCENT,
  checkoutLogo,
  readCheckoutAccentSnapshot,
  saveCheckoutAccentSnapshot,
} from "@/lib/checkoutBranding";

describe("checkoutLogo", () => {
  it("prefers cart org artwork over a cached logo for another team", () => {
    const logo = checkoutLogo(
      {
        slug: "niagara-icedogs",
        branding: { logo: { url: "https://cdn.test/icedogs.png" } },
      },
      {
        slug: "buffalo-bulls",
        name: "Buffalo Bulls",
        primaryColor: "#005bbb",
        logoSrc: "https://cdn.test/bulls.png",
      },
    );
    expect(logo).toContain("icedogs.png");
  });

  it("uses session logo only when it matches the cart org slug", () => {
    const logo = checkoutLogo(
      { slug: "niagara-icedogs" },
      {
        slug: "niagara-icedogs",
        name: "Niagara IceDogs",
        primaryColor: "#c8102e",
        logoSrc: "https://cdn.test/icedogs.png",
      },
    );
    expect(logo).toBe("https://cdn.test/icedogs.png");
  });
});

describe("checkout accent snapshot", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips team accent for checkout success", () => {
    saveCheckoutAccentSnapshot("pi_test", {
      primaryColor: "#c8102e",
      name: "Niagara IceDogs",
      orgSlug: "niagara-icedogs",
    });
    expect(readCheckoutAccentSnapshot("pi_test")).toEqual({
      primaryColor: "#c8102e",
      name: "Niagara IceDogs",
      orgSlug: "niagara-icedogs",
    });
  });

  it("does not persist the platform default blue", () => {
    saveCheckoutAccentSnapshot("pi_test", {
      primaryColor: CHECKOUT_PLATFORM_ACCENT,
    });
    expect(readCheckoutAccentSnapshot("pi_test")).toBeNull();
  });
});