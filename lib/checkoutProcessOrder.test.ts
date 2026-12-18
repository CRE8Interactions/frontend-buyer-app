import { describe, expect, it } from "vitest";
import { buildProcessOrderRequest } from "@/lib/checkoutProcessOrder";

describe("buildProcessOrderRequest", () => {
  it("includes marketingEmailOptIn when the shopper opts in", () => {
    expect(
      buildProcessOrderRequest({ id: "cart-1", total: 40 }, "pi_123", true),
    ).toEqual({
      cart: { id: "cart-1", total: 40, accessPassQuantity: null },
      paymentIntentId: "pi_123",
      trackingCode: null,
      marketingEmailOptIn: true,
    });
  });

  it("omits marketingEmailOptIn when checkout does not collect it", () => {
    expect(
      buildProcessOrderRequest({ id: "cart-1" }, "pi_123"),
    ).not.toHaveProperty("marketingEmailOptIn");
  });
});