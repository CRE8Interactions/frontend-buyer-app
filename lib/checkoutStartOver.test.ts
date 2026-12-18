import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberCheckoutEventRoute } from "@/lib/orgBrandingCache";
import {
  checkoutStartOverLabel,
  checkoutStartOverPath,
} from "@/lib/checkoutStartOver";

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

describe("checkoutStartOver", () => {
  beforeEach(() => {
    mockSessionStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the event ticket route from session when cart event is slim", () => {
    rememberCheckoutEventRoute("niagara-game", "Ab12Cd34");
    expect(checkoutStartOverPath({ event: { name: "Game" } })).toBe(
      "/e/niagara-game/Ab12Cd34/tickets",
    );
    expect(checkoutStartOverLabel({ event: { name: "Game" } })).toBe(
      "Choose tickets again",
    );
  });

  it("falls back to team storefront then browse", () => {
    expect(
      checkoutStartOverPath({
        event: {
          organization: { slug: "niagara-icedogs" },
        },
      }),
    ).toBe("/niagara-icedogs");
    expect(checkoutStartOverPath(null)).toBe("/browse");
  });
});