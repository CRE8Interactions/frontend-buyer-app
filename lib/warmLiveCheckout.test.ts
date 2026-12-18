import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECKOUT_WARM_STORAGE_KEY,
  clearCheckoutSessionMarkers,
  clearCheckoutWarm,
  consumeCheckoutTrackOnce,
  isCheckoutSessionLoaded,
  markCheckoutSessionLoaded,
  readCheckoutWarm,
  type CheckoutWarmSnapshot,
} from "./warmLiveCheckout";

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

const base: CheckoutWarmSnapshot = {
  cartId: "cart-1",
  cart: { id: "cart-1" },
  event: { name: "Game" },
  clientSecret: "cs_test",
  intentId: "pi_test",
  stripeAccountContext: null,
  paymentConnectedAccountId: null,
  fundraisingCampaign: null,
  fundraisingSelection: {
    donationAmount: 0,
    anonymous: false,
    donorMessage: "",
    participantUuid: "",
  },
  warmedAt: Date.now(),
};

describe("readCheckoutWarm", () => {
  beforeEach(() => {
    mockSessionStorage();
  });

  afterEach(() => {
    clearCheckoutWarm();
    vi.unstubAllGlobals();
  });

  it("returns null when nothing is stored", () => {
    expect(readCheckoutWarm("cart-1")).toBeNull();
  });

  it("returns snapshot when cart id matches", () => {
    sessionStorage.setItem(CHECKOUT_WARM_STORAGE_KEY, JSON.stringify(base));
    expect(readCheckoutWarm("cart-1")?.intentId).toBe("pi_test");
  });

  it("returns null when cart id differs", () => {
    sessionStorage.setItem(CHECKOUT_WARM_STORAGE_KEY, JSON.stringify(base));
    expect(readCheckoutWarm("other")).toBeNull();
  });

  it("expires stale snapshots", () => {
    sessionStorage.setItem(
      CHECKOUT_WARM_STORAGE_KEY,
      JSON.stringify({ ...base, warmedAt: Date.now() - 130_000 }),
    );
    expect(readCheckoutWarm("cart-1")).toBeNull();
  });
});

describe("checkout session markers", () => {
  beforeEach(() => {
    mockSessionStorage();
  });

  afterEach(() => {
    clearCheckoutSessionMarkers("cart-1");
    vi.unstubAllGlobals();
  });

  it("tracks loaded state per cart", () => {
    expect(isCheckoutSessionLoaded("cart-1")).toBe(false);
    markCheckoutSessionLoaded("cart-1");
    expect(isCheckoutSessionLoaded("cart-1")).toBe(true);
    clearCheckoutSessionMarkers("cart-1");
    expect(isCheckoutSessionLoaded("cart-1")).toBe(false);
  });

  it("fires checkout track only once per cart", () => {
    expect(consumeCheckoutTrackOnce("cart-1")).toBe(true);
    expect(consumeCheckoutTrackOnce("cart-1")).toBe(false);
  });
});