import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  demoLiveCheckoutCart,
  demoPaymentIntentPayload,
} from "@/lib/demo/fixtures";

vi.mock("@/lib/api", () => ({
  getCart: vi.fn(),
  getPaymentIntent: vi.fn(),
  resolveFundraisingCampaign: vi.fn(),
}));

vi.mock("@/lib/cart", () => ({
  countCartItems: vi.fn(),
  setStoredCart: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  isLoggedIn: vi.fn(() => true),
}));

import {
  getCart,
  getPaymentIntent,
  resolveFundraisingCampaign,
} from "@/lib/api";
import { countCartItems, setStoredCart } from "@/lib/cart";
import {
  CHECKOUT_WARM_STORAGE_KEY,
  clearCheckoutSessionMarkers,
  clearCheckoutWarm,
  consumeCheckoutTrackOnce,
  isCheckoutSessionLoaded,
  markCheckoutSessionLoaded,
  readCheckoutWarm,
  warmLiveCheckout,
  type CheckoutWarmSnapshot,
} from "./warmLiveCheckout";

const mockedGetCart = vi.mocked(getCart);
const mockedGetPaymentIntent = vi.mocked(getPaymentIntent);
const mockedResolveCampaign = vi.mocked(resolveFundraisingCampaign);
const mockedCountCartItems = vi.mocked(countCartItems);
const mockedSetStoredCart = vi.mocked(setStoredCart);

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

  it("returns cart-only warm snapshots without client secret", () => {
    sessionStorage.setItem(
      CHECKOUT_WARM_STORAGE_KEY,
      JSON.stringify({
        ...base,
        clientSecret: "",
        intentId: "",
        cartOnly: true,
      }),
    );
    expect(readCheckoutWarm("cart-1")?.cartOnly).toBe(true);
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

describe("warmLiveCheckout", () => {
  beforeEach(() => {
    mockSessionStorage();
    vi.clearAllMocks();
    mockedCountCartItems.mockReturnValue(1);
    mockedGetCart.mockResolvedValue({
      data: demoLiveCheckoutCart(),
    } as never);
    mockedGetPaymentIntent.mockResolvedValue({
      data: demoPaymentIntentPayload(),
    } as never);
    mockedResolveCampaign.mockRejectedValue(new Error("skip"));
  });

  afterEach(() => {
    clearCheckoutWarm();
    vi.unstubAllGlobals();
  });

  it("loads cart and payment intent then stores a warm snapshot for checkout", async () => {
    const snapshot = await warmLiveCheckout("demo-cart-0001");

    expect(mockedGetCart).toHaveBeenCalledWith("demo-cart-0001");
    expect(mockedGetPaymentIntent).toHaveBeenCalled();
    expect(mockedSetStoredCart).toHaveBeenCalledWith("demo-cart-0001", 1);
    expect(snapshot.intentId).toBe("pi_demo_0001");
    expect(snapshot.clientSecret).toBe("cs_test_demo_secret");
    expect(readCheckoutWarm("demo-cart-0001")?.cartId).toBe("demo-cart-0001");
  });

  it("rejects when getCart returns no cart id", async () => {
    mockedGetCart.mockResolvedValue({ data: { event: {} } } as never);

    await expect(warmLiveCheckout("demo-cart-0001")).rejects.toThrow(
      "cart_missing",
    );
  });

  it("rejects event carts that omit event data", async () => {
    mockedGetCart.mockResolvedValue({
      data: demoLiveCheckoutCart({ event: null, tickets: [{ sectionId: "1" }] }),
    } as never);

    await expect(warmLiveCheckout("demo-cart-0001")).rejects.toThrow(
      "event_missing",
    );
  });
});