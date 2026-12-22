/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  PaymentIntent,
  PaymentMethod,
  StripeElements,
} from "@stripe/stripe-js";
import {
  cardDetailsFromPaymentElements,
  cardDetailsFromPaymentIntent,
  checkoutPaymentIntentId,
  orderWithCheckoutPaymentMethod,
  persistCheckoutPaymentHandoff,
  readCheckoutPaymentMethodIdSnapshot,
  readCheckoutPaymentMethodSnapshot,
  saveCheckoutPaymentMethodSnapshot,
} from "@/lib/checkoutPaymentMethod";
import {
  buildCheckoutSuccessSummaryRows,
  checkoutSuccessPaymentMethodLabel,
} from "@/lib/checkoutSuccessSummary";

describe("checkoutPaymentIntentId", () => {
  it("prefers paymentIntentId on the order over the URL", () => {
    expect(
      checkoutPaymentIntentId(
        { paymentIntentId: "pi_order" },
        "pi_url",
      ),
    ).toBe("pi_order");
  });
});

describe("checkout payment method snapshot", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fills last4 on success when the order API omits card details", () => {
    saveCheckoutPaymentMethodSnapshot("pi_checkout_4242", {
      last4: "4242",
      cardBrand: "visa",
      paymentMethodType: "card",
    });
    const merged = orderWithCheckoutPaymentMethod(
      { total: 32.78, paymentMethodType: undefined, paymentOption: "card" },
      "pi_checkout_4242",
    );
    expect(checkoutSuccessPaymentMethodLabel(merged)).toBe("Visa ending 4242");
    expect(readCheckoutPaymentMethodSnapshot("pi_checkout_4242")).toEqual({
      last4: "4242",
      cardBrand: "visa",
      paymentMethodType: "card",
    });
  });

  it("reads card details from createConfirmationToken on the Payment Element", async () => {
    const createConfirmationToken = vi.fn().mockResolvedValue({
      confirmationToken: {
        id: "ctoken_1",
        object: "confirmation_token",
        payment_method_preview: {
          type: "card",
          card: { brand: "visa", last4: "4242" },
        },
      },
    });
    const createPaymentMethod = vi.fn();
    const stripe = {
      createConfirmationToken,
      createPaymentMethod,
    } as unknown as import("@stripe/stripe-js").Stripe;
    const elements = {} as StripeElements;
    const { snapshot } = await cardDetailsFromPaymentElements(stripe, elements);
    expect(snapshot).toEqual({
      last4: "4242",
      cardBrand: "visa",
      paymentMethodType: "card",
    });
    expect(createConfirmationToken).toHaveBeenCalledWith({ elements });
    expect(createPaymentMethod).not.toHaveBeenCalled();
  });

  it("falls back to createPaymentMethod when confirmation token has no card preview", async () => {
    const createConfirmationToken = vi.fn().mockResolvedValue({
      confirmationToken: {
        id: "ctoken_1",
        object: "confirmation_token",
        payment_method_preview: { type: "card" },
      },
    });
    const createPaymentMethod = vi.fn().mockResolvedValue({
      paymentMethod: {
        id: "pm_1",
        type: "card",
        card: { brand: "visa", last4: "4242" },
      } as PaymentMethod,
    });
    const stripe = {
      createConfirmationToken,
      createPaymentMethod,
    } as unknown as import("@stripe/stripe-js").Stripe;
    const { snapshot, paymentMethodId } = await cardDetailsFromPaymentElements(
      stripe,
      {} as StripeElements,
    );
    expect(snapshot?.last4).toBe("4242");
    expect(paymentMethodId).toBe("pm_1");
  });

  it("reads card details from an expanded payment method on the intent", async () => {
    const stripe = {
      retrievePaymentIntent: vi.fn(),
    } as unknown as import("@stripe/stripe-js").Stripe;
    const card = await cardDetailsFromPaymentIntent(stripe, {
      payment_method: {
        id: "pm_1",
        object: "payment_method",
        type: "card",
        card: { brand: "visa", last4: "4242" },
      } as PaymentMethod,
    } as PaymentIntent);
    expect(card).toEqual({
      last4: "4242",
      cardBrand: "visa",
      paymentMethodType: "card",
    });
  });

  it("stores payment method id and card snapshot on handoff", () => {
    persistCheckoutPaymentHandoff("pi_handoff", {
      card: { last4: "4242", cardBrand: "visa", paymentMethodType: "card" },
      paymentMethodId: "pm_handoff",
      stripeUsesConnectedAccount: false,
      connectedAccountId: "acct_test",
    });
    expect(readCheckoutPaymentMethodIdSnapshot("pi_handoff")).toEqual({
      paymentMethodId: "pm_handoff",
      stripeUsesConnectedAccount: false,
      connectedAccountId: "acct_test",
    });
    expect(readCheckoutPaymentMethodSnapshot("pi_handoff")).toEqual({
      last4: "4242",
      cardBrand: "visa",
      paymentMethodType: "card",
    });
  });

  it("uses Paid with from snapshot in success summary rows", () => {
    saveCheckoutPaymentMethodSnapshot("pi_sum", {
      last4: "4242",
      cardBrand: "visa",
      paymentMethodType: "card",
    });
    const rows = buildCheckoutSuccessSummaryRows(
      { total: 10, tickets: [{ cost: 10 }] },
      "pi_sum",
    );
    expect(rows[0]).toEqual({ label: "Paid with", value: "Visa ending 4242" });
  });
});