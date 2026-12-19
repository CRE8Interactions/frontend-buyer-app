import { describe, expect, it } from "vitest";
import { getPrimaryTicketFeeBreakdown } from "@/lib/checkoutTicketFees";

describe("getPrimaryTicketFeeBreakdown", () => {
  it("sums fee lines across tickets", () => {
    const cost = 21.39;
    const tickets = [
      { cost, offer: { name: "Standard Admission" } },
      { cost, offer: { name: "Standard Admission" } },
    ];
    const am_pricing_objects = [
      {
        id: 1,
        offerPrice: 14.61,
        serviceFee: 5,
        paymentProcessingFee: 1.78,
        totalDue: cost,
      },
    ];
    expect(getPrimaryTicketFeeBreakdown(tickets, am_pricing_objects)).toMatchObject(
      {
        serviceFee: 10,
        processingFee: 3.56,
        groups: [{ unitPrice: 14.61, quantity: 2, subtotal: 29.22 }],
      },
    );
  });
});