/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { demoFlexPackCheckoutCart, demoLiveCheckoutCart } from "@/lib/demo/fixtures";
import { saveCheckoutPromoLabelSnapshot } from "@/lib/checkoutPromo";
import {
  ledgerCartForPaidOrder,
  ledgerOf,
  normalizeOrderForLedger,
  orderLedgerRows,
  readCheckoutLedgerSnapshot,
  saveCheckoutLedgerSnapshot,
} from "@/lib/checkoutLedger";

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

  it("shows facility fee when pricing objects include ticketFacilityFee", () => {
    const cost = 23.39;
    const cart = demoLiveCheckoutCart({
      total: cost * 2,
      salesTax: 0,
      tickets: [
        { cost, offer: { name: "Standard Admission" } },
        { cost, offer: { name: "Standard Admission" } },
      ],
      am_pricing_objects: [
        {
          id: 5266,
          name: "P1",
          offerPrice: 14.61,
          serviceFee: 5,
          ticketFacilityFee: 2,
          paymentProcessingFee: 1.78,
          taxPerTicket: 0,
          totalDue: cost,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")?.value).toBe("$4.00");
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.value).toBe("$29.22");
  });

  it("shows P2 facility fee from pricing object fee field when cart cost excludes it", () => {
    const ticketCost = 30.74;
    const cart = demoLiveCheckoutCart({
      total: ticketCost * 2 + 6,
      salesTax: 0,
      tickets: [
        { cost: ticketCost, PLName: "P2", offer: { name: "Standard Admission" } },
        { cost: ticketCost, PLName: "P2", offer: { name: "Standard Admission" } },
      ],
      am_pricing_objects: [
        {
          id: 9187,
          name: "P2",
          offerPrice: 26,
          fee: 3,
          ticketFacilityFee: 3,
          serviceFee: 3.5,
          paymentProcessingFee: 1.24,
          totalDue: 33.74,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")?.value).toBe("$6.00");
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.value).toBe("$52.00");
  });

  it("shows one facility fee when two P2 levels share a name but different totals", () => {
    const cart = demoLiveCheckoutCart({
      total: 64.4,
      serviceFee: 7,
      processingFee: 2.32,
      salesTax: 0,
      tickets: [
        { cost: 30.66, PLName: "P2", offer: { name: "Standard Admission" } },
        { cost: 33.74, PLName: "P2", offer: { name: "Standard Admission" } },
      ],
      am_pricing_objects: [
        {
          id: 5292,
          name: "P2",
          offerPrice: 26,
          fee: 0,
          ticketFacilityFee: 0,
          serviceFee: 3.5,
          paymentProcessingFee: 1.16,
          totalDue: 30.66,
        },
        {
          id: 9187,
          name: "P2",
          offerPrice: 26,
          fee: 3,
          ticketFacilityFee: 3,
          serviceFee: 3.5,
          paymentProcessingFee: 1.24,
          totalFees: 7.74,
          ticketCostWithFees: 32.5,
          totalDue: 33.74,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")?.value).toBe("$3.00");
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.value).toBe("$52.00");
  });

  it("merges facility fields from priceObject when cart list omits them", () => {
    const ticketCost = 32.2;
    const cart = demoLiveCheckoutCart({
      total: 64.4,
      serviceFee: 7,
      processingFee: 2.32,
      salesTax: 0,
      tickets: [
        { cost: ticketCost, PLName: "P2", offer: { name: "Standard Admission" } },
        { cost: ticketCost, PLName: "P2", offer: { name: "Standard Admission" } },
      ],
      am_pricing_objects: [
        {
          id: 9187,
          name: "P2",
          offerPrice: 27.54,
          serviceFee: 3.5,
          paymentProcessingFee: 1.16,
          totalDue: 33.74,
        },
      ],
      priceObject: {
        am_pricing_objects: [
          {
            id: 9187,
            name: "P2",
            offerPrice: 27.54,
            fee: 3,
            ticketFacilityFee: 3,
            serviceFee: 3.5,
            paymentProcessingFee: 1.16,
          },
        ],
      },
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")?.value).toBe("$6.00");
  });

  it("uses cart-level facilityFee when pricing objects omit facility lines", () => {
    const cost = 21.39;
    const cart = demoLiveCheckoutCart({
      total: cost * 2 + 3,
      facilityFee: 3,
      salesTax: 0,
      tickets: [
        { cost, offer: { name: "Standard Admission" } },
        { cost, offer: { name: "Standard Admission" } },
      ],
      am_pricing_objects: [
        {
          id: 5266,
          name: "P1",
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          taxPerTicket: 0,
          totalDue: cost,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")?.value).toBe("$3.00");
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

  it("uses the normal Tickets line label when promo strike row is present", () => {
    const unitCost = 21.39;
    const cart = demoLiveCheckoutCart({
      total: unitCost * 2,
      salesTax: 0,
      serviceFee: 5,
      processingFee: 1.78,
      tickets: [
        { cost: unitCost, sectionName: "108" },
        { cost: unitCost, sectionName: "108" },
      ],
      am_pricing_objects: [
        {
          id: 5266,
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          taxPerTicket: 0,
          totalDue: unitCost,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, 42.78);
    expect(rows[0].label).toBe("Tickets: $14.61 × 2");
    expect(rows[0].value).toBe("$42.78");
    expect(rows[0].strike).toBe(true);
    expect(rows[0].label).not.toMatch(/^\d+ items$/);
  });

  it("does not average ticket price when a checkout snapshot exists after reload", () => {
    const unitCost = 21.39;
    const snapshot = demoLiveCheckoutCart({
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
    const intentId = "pi_test_reload";
    saveCheckoutLedgerSnapshot(intentId, snapshot);
    const skinnyApiOrder = {
      total: 42.78,
      salesTax: 0,
      tickets: [{ sectionNumber: "108" }, { sectionNumber: "108" }],
    };
    const rows = orderLedgerRows(skinnyApiOrder, 0, intentId);
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.label).toBe(
      "Tickets: $14.61 × 2",
    );
    expect(readCheckoutLedgerSnapshot(intentId)?.tickets?.length).toBe(2);
  });

  it("normalizeOrderForLedger hydrates ticket cost from nested pricing", () => {
    const order = normalizeOrderForLedger({
      total: 42.78,
      tickets: [
        {
          am_pricing_object: {
            offerPrice: 14.61,
            serviceFee: 5,
            paymentProcessingFee: 1.78,
            taxPerTicket: 0,
            totalDue: 21.39,
          },
        },
        {
          am_pricing_object: {
            offerPrice: 14.61,
            serviceFee: 5,
            paymentProcessingFee: 1.78,
            taxPerTicket: 0,
            totalDue: 21.39,
          },
        },
      ],
    });
    const rows = ledgerOf(ledgerCartForPaidOrder(order), 0, null);
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.label).toBe(
      "Tickets: $14.61 × 2",
    );
  });

  it("shows Tickets and Tax for complimentary orders with zero total", () => {
    const cart = demoLiveCheckoutCart({
      total: 0,
      salesTax: 0,
      tickets: [
        { cost: 0, offer: { freeOffer: true, name: "U6 Knights" } },
        { cost: 0, offer: { freeOffer: true, name: "U6 Knights" } },
      ],
      am_pricing_objects: [
        {
          id: 1,
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          taxPerTicket: 0,
          totalDue: 0,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label.startsWith("Tickets:"))?.value).toBe("$0.00");
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$0.00");
    expect(rows.find((r) => r.label === "Service Fee")?.value).toBe("$0.00");
    expect(rows.find((r) => r.label === "Tax")?.value).toBe("$0.00");
  });

  it("shows promo code from checkout snapshot when order omits promo metadata", () => {
    saveCheckoutPromoLabelSnapshot("pi_promo", "XNID2627");
    const rows = orderLedgerRows(
      {
        total: 32.78,
        discountApplied: 10,
        tickets: [{ cost: 18 }, { cost: 18 }],
      },
      0,
      "pi_promo",
    );
    const promoRow = rows.find((r) => r.value === "-$10.00");
    expect(promoRow?.label).toBe("XNID2627");
  });

  it("uses promo code on the order when the API returns it", () => {
    const rows = orderLedgerRows(
      {
        total: 32.78,
        discountApplied: 10,
        promoCode: { code: "SAVE10", name: "Season discount" },
        tickets: [{ cost: 18 }],
      },
      0,
      "pi_api",
    );
    const promoRow = rows.find((r) => r.value === "-$10.00");
    expect(promoRow?.label).toBe("Season discount");
  });

  it("itemizes flex packs like events, with $1 service fee per voucher", () => {
    const cart = demoFlexPackCheckoutCart();
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label.startsWith("Vouchers:"))?.label).toBe(
      "Vouchers: $6.25 × 4",
    );
    expect(rows.find((r) => r.label.startsWith("Vouchers:"))?.value).toBe("$25.00");
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$1.14");
    expect(rows.find((r) => r.label === "Service Fee")?.value).toBe("$4.00");
    expect(rows.find((r) => r.label === "Facility Fee")).toBeUndefined();
    expect(rows.find((r) => r.label === "Tax")?.value).toBe("$0.00");
  });

  it("lists custom fees from cart packageWebsiteFeeSnapshot when flex_pack omits customFees", () => {
    const cart = demoFlexPackCheckoutCart({
      total: 69.64,
      processingFee: 2.91,
      serviceFee: 4,
      flex_pack: {
        name: "WENDYS FAMILY 4 PACK",
        price: 63.39,
        gameTickets: 4,
      },
      packageWebsiteFeeSnapshot: {
        source: "package-custom-fee",
        customFeeLines: [{ id: 34, name: "Wendy's Fee", amount: 22.6 }],
        customFeeAmount: 22.6,
        processingFee: 2.91,
        totalPrice: 92.9,
      },
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Wendy's Fee")?.value).toBe("$22.60");
  });

  it("omits facility fee on flex packs but lists custom fees", () => {
    const cart = demoFlexPackCheckoutCart({
      total: 42.28,
      flex_pack: {
        name: "Pick-4 Flex Pack",
        price: 25,
        gameTickets: 4,
        customFees: [{ id: 1, name: "Happy Dad", option: "amount", feeAmount: 13.28 }],
        organization: {
          isTaxable: false,
          fee_structure: {
            stripeCharge: "0.30",
            stripeServicePecentage: "0.029",
          },
        },
      },
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")).toBeUndefined();
    expect(rows.find((r) => r.label === "Happy Dad")?.value).toBe("$13.28");
  });

  it("omits facility fee on event orders when the amount is zero", () => {
    const cart = demoLiveCheckoutCart({
      total: 0,
      salesTax: 0,
      tickets: [
        { cost: 0, offer: { freeOffer: true, name: "U6 Knights" } },
        { cost: 0, offer: { freeOffer: true, name: "U6 Knights" } },
      ],
      am_pricing_objects: [
        {
          id: 1,
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          ticketFacilityFee: 2,
          taxPerTicket: 0,
          totalDue: 0,
        },
      ],
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label === "Facility Fee")).toBeUndefined();
  });

  it("waives flex voucher service fee for complimentary packs", () => {
    const cart = demoFlexPackCheckoutCart({
      total: 0,
      processingFee: 0,
      flex_pack: { name: "Comp Pick-4", price: 0, gameTickets: 4 },
    });
    const rows = ledgerOf(cart, 0, null);
    expect(rows.find((r) => r.label.startsWith("Vouchers:"))?.value).toBe("$0.00");
    expect(rows.find((r) => r.label === "Service Fee")?.value).toBe("$0.00");
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$0.00");
  });

  it("uses packageWebsiteFeeSnapshot processing fee when order processingFee differs", () => {
    const order = {
      total: 69.64,
      processingFee: 3.74,
      serviceFee: 4,
      salesTax: 0,
      flex_pack: {
        name: "WENDYS FAMILY 4 PACK",
        price: 63.39,
        gameTickets: 4,
      },
      packageWebsiteFeeSnapshot: {
        processingFee: 2.91,
        customFeeLines: [{ id: 34, name: "Wendy's Fee", amount: 22.6 }],
      },
    };
    const rows = orderLedgerRows(order);
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$2.91");
    expect(rows.find((r) => r.label === "Wendy's Fee")?.value).toBe("$22.60");
  });

  it("orderLedgerRows matches ledgerOf for flex pack orders", () => {
    const order = {
      total: 30.14,
      processingFee: 1.14,
      salesTax: 0,
      flex_pack: { name: "Pick-4 Flex Pack", price: 25, gameTickets: 4 },
    };
    expect(orderLedgerRows(order)).toEqual(ledgerOf(demoFlexPackCheckoutCart(), 0, null));
  });

  it("orderLedgerRows matches ledgerOf for seated orders", () => {
    const order = {
      total: 42.78,
      serviceFee: 5,
      processingFee: 1.78,
      salesTax: 0,
      tickets: [{ cost: 18 }, { cost: 18 }],
    };
    const checkoutRows = ledgerOf(
      demoLiveCheckoutCart({
        total: 42.78,
        serviceFee: 5,
        processingFee: 1.78,
        salesTax: 0,
        tickets: [
          { cost: 18, sectionName: "H" },
          { cost: 18, sectionName: "H" },
        ],
      }),
      0,
      null,
    );
    expect(orderLedgerRows(order)).toEqual(checkoutRows);
  });
});