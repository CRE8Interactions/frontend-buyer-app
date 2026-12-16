import { describe, expect, it } from "vitest";
import {
  FLEX_PACK_VOUCHER_SERVICE_FEE,
  getFlexPackCartSubtotal,
  getFlexPackVoucherServiceFee,
  isCompFlexPack,
  quoteFlexPackPurchase,
} from "./flexPackFees";

describe("flexPackFees", () => {
  it("charges $1 per voucher for paid flex packs", () => {
    const flexPack = { price: 500, gameTickets: 50 };
    expect(isCompFlexPack(flexPack)).toBe(false);
    expect(getFlexPackVoucherServiceFee(flexPack)).toBe(50);
    expect(getFlexPackCartSubtotal(flexPack)).toBe(550);
  });

  it("quotes the all-in price checkout charges for a taxable flex pack", () => {
    const quote = quoteFlexPackPurchase({
      price: 79,
      gameTickets: 7,
      organization: {
        isTaxable: true,
        taxRate: { estimatedCombinedRate: 0.07 },
        fee_structure: {
          stripeCharge: "0.30",
          stripeServicePecentage: "0.029",
        },
      },
    });

    expect(quote.voucherFee).toBe(7);
    expect(quote.buyerTotal).toBe(94.99);
    expect(quote.pricedWithTaxesAndFees).toBe(true);
  });

  it("uses the standard per-voucher fee constant", () => {
    expect(FLEX_PACK_VOUCHER_SERVICE_FEE).toBe(1);
  });
});