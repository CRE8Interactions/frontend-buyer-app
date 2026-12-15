import { describe, expect, it } from "vitest";
import { flexPackDisplayPrice, flexPackPriceIncludesTaxesAndFees } from "./flexPackPrice";

describe("flexPackDisplayPrice", () => {
  it("returns the pack price when there are no custom fees or org pricing", () => {
    expect(flexPackDisplayPrice({ price: 145 })).toBe(145);
    expect(flexPackPriceIncludesTaxesAndFees({ price: 145 })).toBe(false);
  });

  it("shows the checkout total when tax and card fees are known", () => {
    const flexPack = {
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
    };

    expect(flexPackDisplayPrice(flexPack)).toBe(94.99);
    expect(flexPackPriceIncludesTaxesAndFees(flexPack)).toBe(true);
  });

  it("adds dollar custom fees to the pack price when taxes are not quoted", () => {
    expect(
      flexPackDisplayPrice({
        price: 150,
        customFees: [{ id: 1, name: "Happy Dad", option: "amount", feeAmount: 13.28 }],
      }),
    ).toBe(163.28);
  });
});