import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoLiveCheckoutCart } from "@/lib/demo/fixtures";
import type { TicketGroup } from "@/stores/filtersStore";
import {
  checkoutSuccessPath,
  completeComplimentaryCheckout,
  complimentaryCheckoutSuccessUrl,
  loginUrlForComplimentaryCheckout,
  routeAfterPlacingCart,
  selectionIsComplimentaryWebsiteCart,
} from "./complimentaryCheckout";

vi.mock("@/lib/api", () => ({
  processFreeOrder: vi.fn(),
  getCart: vi.fn(),
}));

vi.mock("@/lib/warmLiveCheckout", () => ({
  warmLiveCheckout: vi.fn(),
}));

import { getCart, processFreeOrder } from "@/lib/api";
import { readCheckoutLedgerSnapshot } from "@/lib/checkoutLedger";
import { warmLiveCheckout } from "@/lib/warmLiveCheckout";

const mockedProcessFree = vi.mocked(processFreeOrder);
const mockedGetCart = vi.mocked(getCart);
const mockedWarm = vi.mocked(warmLiveCheckout);

describe("selectionIsComplimentaryWebsiteCart", () => {
  it("is true when every seat is a free offer", () => {
    const picks = [
      { GA: false, price: 20, offer: { freeOffer: true } },
      { GA: false, price: 20, free: true },
    ] as TicketGroup[];
    expect(selectionIsComplimentaryWebsiteCart(picks)).toBe(true);
  });

  it("is false when any seat is paid", () => {
    const picks = [
      { GA: false, price: 0, offer: { freeOffer: true } },
      { GA: false, price: 25, offer: { freeOffer: false } },
    ] as TicketGroup[];
    expect(selectionIsComplimentaryWebsiteCart(picks)).toBe(false);
  });
});

describe("complimentary checkout URLs", () => {
  it("builds the success completion URL and login return URL", () => {
    const cart = "cart-99";
    expect(complimentaryCheckoutSuccessUrl(cart)).toBe(
      "/checkout/checkout-success/?cartId=cart-99",
    );
    expect(loginUrlForComplimentaryCheckout(cart)).toBe(
      `/login/?from=${encodeURIComponent("/checkout/checkout-success/?cartId=cart-99")}`,
    );
    expect(checkoutSuccessPath("pi_abc")).toBe(
      "/checkout/checkout-success/?intentId=pi_abc",
    );
  });
});

describe("completeComplimentaryCheckout", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
    vi.clearAllMocks();
    mockedProcessFree.mockResolvedValue({
      data: { paymentIntentId: "pi_free_1", id: "order-1" },
    } as never);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves ledger snapshot from provided cart for success breakdown", async () => {
    const cart = demoLiveCheckoutCart({
      total: 0,
      tickets: [{ cost: 0, offer: { freeOffer: true } }],
    });
    await expect(completeComplimentaryCheckout("cart-free", cart)).resolves.toBe(
      "pi_free_1",
    );
    expect(readCheckoutLedgerSnapshot("pi_free_1")?.tickets?.length).toBe(1);
    expect(mockedGetCart).not.toHaveBeenCalled();
  });

  it("throws when the API does not return a payment intent", async () => {
    mockedProcessFree.mockResolvedValue({ data: {} } as never);
    await expect(completeComplimentaryCheckout("cart-x")).rejects.toThrow(
      /could not complete your order/i,
    );
  });
});

describe("routeAfterPlacingCart", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const sessionStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    };
    vi.stubGlobal("sessionStorage", sessionStorage);
    vi.stubGlobal("window", {
      sessionStorage,
      location: { href: "" },
    } as unknown as Window & typeof globalThis);
    mockedProcessFree.mockResolvedValue({
      data: { paymentIntentId: "pi_free_2", id: "order-2" },
    } as never);
    mockedWarm.mockResolvedValue({} as never);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends unauthenticated complimentary carts to login", async () => {
    await routeAfterPlacingCart({
      cartId: "cart-1",
      isAuthenticated: false,
      router: { push: vi.fn(), replace: vi.fn() },
      complimentary: true,
    });
    expect(window.location.href).toBe(
      loginUrlForComplimentaryCheckout("cart-1"),
    );
  });

  it("routes paid carts to checkout and warms when signed in", async () => {
    const replace = vi.fn();
    const push = vi.fn();
    await routeAfterPlacingCart({
      cartId: "cart-2",
      isAuthenticated: true,
      router: { push, replace },
      complimentary: false,
    });
    expect(mockedWarm).toHaveBeenCalledWith("cart-2");
    expect(push).toHaveBeenCalledWith("/checkout/?cartId=cart-2");
  });

  it("completes complimentary carts for signed-in shoppers on success", async () => {
    const replace = vi.fn();
    await routeAfterPlacingCart({
      cartId: "cart-3",
      isAuthenticated: true,
      router: { push: vi.fn(), replace },
      complimentary: true,
    });
    expect(replace).toHaveBeenCalledWith(checkoutSuccessPath("pi_free_2"));
  });
});