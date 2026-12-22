import { describe, expect, it } from "vitest";
import type { TicketGroup } from "@/stores/filtersStore";
import {
  checkoutSuccessPath,
  complimentaryCheckoutSuccessUrl,
  loginUrlForComplimentaryCheckout,
  selectionIsComplimentaryWebsiteCart,
} from "./complimentaryCheckout";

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