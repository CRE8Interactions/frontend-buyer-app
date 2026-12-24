import { describe, expect, it } from "vitest";
import {
  FLEX_PACK_VOUCHER_SERVICE_FEE,
  flexPackLedgerCustomFeeRows,
  flexPackLedgerCustomFeeRowsForCart,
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

  it("reads custom fee lines from the cart fee snapshot", () => {
    const lines = flexPackLedgerCustomFeeRowsForCart({
      flex_pack: { price: 63.39, gameTickets: 4 },
      packageWebsiteFeeSnapshot: {
        customFeeLines: [{ id: 34, name: "Wendy's Fee", amount: 22.6 }],
      },
    });
    expect(lines).toEqual([{ id: 34, name: "Wendy's Fee", amount: 22.6 }]);
  });

  it("quotes custom fee lines for the checkout ledger", () => {
    const lines = flexPackLedgerCustomFeeRows({
      price: 150,
      gameTickets: 4,
      customFees: [{ id: 1, name: "Happy Dad", option: "amount", feeAmount: 13.28 }],
      organization: {
        fee_structure: { stripeCharge: "0.30", stripeServicePecentage: "0.029" },
      },
    });
    expect(lines).toEqual([{ id: 1, name: "Happy Dad", amount: 13.28 }]);
  });
});