import { describe, expect, it } from "vitest";
import { demoLiveCheckoutCart } from "@/lib/demo/fixtures";
import { ledgerOf } from "@/lib/checkoutLedger";

describe("ledgerOf", () => {
  it("shows Tickets unit × count and Tax at zero for seated carts", () => {
    const cart = demoLiveCheckoutCart({
      total: 42.78,
      serviceFee: 5,
      processingFee: 1.78,
      salesTax: 0,
      tickets: [
        { cost: 18, sectionName: "H" },
        { cost: 18, sectionName: "H" },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.value).toBe("$36.00");
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$1.78");
    expect(rows.find((r) => r.label === "Service Fee")?.value).toBe("$5.00");
    expect(rows.find((r) => r.label === "Tax")?.value).toBe("$0.00");
  });

  it("reads processing and service fees from am_pricing_objects when cart omits them", () => {
    const unitCost = 21.39;
    const cart = demoLiveCheckoutCart({
      total: unitCost * 2,
      salesTax: 0,
      tickets: [
        { cost: unitCost, offer: { name: "Standard Admission" } },
        { cost: unitCost, offer: { name: "Standard Admission" } },
      ],
      am_pricing_objects: [
        {
          id: 5266,
          name: "P1",
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          taxPerTicket: 0,
          totalDue: unitCost,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.value).toBe("$29.22");
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$3.56");
    expect(rows.find((r) => r.label === "Service Fee")?.value).toBe("$10.00");
  });

  it("keeps Tax at zero when promo strike row is present", () => {
    const cart = demoLiveCheckoutCart({ salesTax: 0, totalTax: 0, total: 40 });
    const rows = ledgerOf(cart, 0, 50);
    expect(rows.find((r) => r.label === "Tax")?.value).toBe("$0.00");
    expect(rows.some((r) => r.strike)).toBe(true);
  });
});