import { describe, expect, it } from "vitest";
import {
  checkoutTotalDueDetailPrefix,
  checkoutTotalDueFinePrint,
} from "@/lib/checkoutTotalDueDetail";
import { flexPackDisplayPrice } from "@/lib/flexPackPrice";

describe("checkoutTotalDueDetailPrefix", () => {
  it("shows all-in per voucher for flex packs from the display total", () => {
    expect(
      checkoutTotalDueDetailPrefix(
        [
          {
            key: "flex",
            title: "Pick-4",
            note: "4 vouchers, any game",
            amount: 63.39,
            unitCount: 4,
            unitLabels: { one: "voucher", other: "vouchers" },
          },
        ],
        92.9,
      ),
    ).toBe("4 vouchers × $23.23 · ");
  });

  it("matches storefront per-voucher price from the flex pack quote", () => {
    const flexPack = {
      price: 63.39,
      gameTickets: 4,
      customFees: [
        { id: 34, name: "Wendy's Fee", option: "amount", feeAmount: 22.6 },
      ],
      organization: {
        isTaxable: false,
        taxRate: { estimatedCombinedRate: 0 },
        fee_structure: {
          stripeCharge: "0.30",
          stripeServicePecentage: "0.029",
        },
      },
    };
    expect(flexPackDisplayPrice(flexPack)).toBe(92.9);
    expect(
      checkoutTotalDueDetailPrefix(
        [
          {
            key: "flex",
            title: "WENDYS FAMILY 4 PACK",
            note: "4 vouchers, any game",
            amount: 63.39,
            unitCount: 4,
            unitLabels: { one: "voucher", other: "vouchers" },
          },
        ],
        92.88,
        flexPack,
      ),
    ).toBe("4 vouchers × $23.23 · ");
  });

  it("omits taxes-and-fees copy for flex packs that add fees at checkout", () => {
    expect(checkoutTotalDueFinePrint({ price: 145 })).toBe("");
    expect(
      checkoutTotalDueFinePrint({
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
      }),
    ).toBe("taxes and fees included");
  });

  it("keeps the seated single-line note", () => {
    expect(
      checkoutTotalDueDetailPrefix(
        [
          {
            title: "Sec 108",
            note: "2 seats × $21.39",
            amount: 42.78,
            seat: { section: "108", row: "C", seats: "1-2", count: 2 },
          },
        ],
        42.78,
      ),
    ).toBe("2 seats × $21.39 · ");
  });
});