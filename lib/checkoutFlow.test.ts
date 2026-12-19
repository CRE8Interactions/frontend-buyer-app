import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoLiveCheckoutCart, demoPaymentIntentPayload } from "@/lib/demo/fixtures";
import { isGuestEligibleCart } from "@/lib/guestCheckout";
import { buildPaymentIntentRequest } from "@/lib/fundraisingCheckout";

vi.mock("@/lib/api", () => ({
  getCart: vi.fn(),
  getPaymentIntent: vi.fn(),
  resolveFundraisingCampaign: vi.fn(),
}));

vi.mock("@/lib/cart", () => ({
  countCartItems: vi.fn(() => 2),
  setStoredCart: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  isLoggedIn: vi.fn(),
}));

import { getCart, getPaymentIntent, resolveFundraisingCampaign } from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";
import { warmLiveCheckout, readCheckoutWarm } from "@/lib/warmLiveCheckout";

const mockedGetCart = vi.mocked(getCart);
const mockedGetPaymentIntent = vi.mocked(getPaymentIntent);
const mockedIsLoggedIn = vi.mocked(isLoggedIn);

describe("tickets to checkout (logged out vs in)", () => {
  beforeEach(() => {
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
    vi.clearAllMocks();
    mockedGetCart.mockResolvedValue({ data: demoLiveCheckoutCart() } as never);
    mockedGetPaymentIntent.mockResolvedValue({
      data: demoPaymentIntentPayload(),
    } as never);
    vi.mocked(resolveFundraisingCampaign).mockRejectedValue(new Error("skip"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("guest-eligible ticket carts can warm without payment intent when logged out", async () => {
    const cart = demoLiveCheckoutCart();
    expect(isGuestEligibleCart(cart)).toBe(true);
    mockedIsLoggedIn.mockReturnValue(false);

    const snapshot = await warmLiveCheckout("demo-cart-0001");

    expect(mockedGetPaymentIntent).not.toHaveBeenCalled();
    expect(snapshot.cartOnly).toBe(true);
    expect(snapshot.clientSecret).toBe("");
    expect(readCheckoutWarm("demo-cart-0001")?.cart).toBeTruthy();
  });

  it("logged-in warm loads payment intent", async () => {
    mockedIsLoggedIn.mockReturnValue(true);

    await warmLiveCheckout("demo-cart-0001");

    expect(mockedGetPaymentIntent).toHaveBeenCalledTimes(1);
  });

  it("guest payload is attached to payment intent requests after guest step", () => {
    const cart = demoLiveCheckoutCart();
    const body = buildPaymentIntentRequest(cart, cart.event, null, {
      email: "fan@example.com",
      firstName: "Jordan",
      lastName: "Reyes",
      marketingEmailOptIn: true,
    });
    expect(body.guest).toEqual({
      email: "fan@example.com",
      firstName: "Jordan",
      lastName: "Reyes",
      marketingEmailOptIn: true,
    });
  });
});