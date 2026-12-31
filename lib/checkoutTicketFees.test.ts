import { describe, expect, it } from "vitest";
import { demoFlexPackCheckoutCart } from "@/lib/demo/fixtures";
import {
  checkoutTicketUnitPrice,
  getPrimaryTicketFeeBreakdown,
  resolveCheckoutFeeLines,
} from "@/lib/checkoutTicketFees";

describe("checkoutTicketUnitPrice", () => {
  it("uses primary cart cost for non-resale tickets", () => {
    expect(checkoutTicketUnitPrice({ cost: 21.39, offer: { name: "GA" } })).toBe(
      21.39,
    );
  });

  it("uses resale all-in totalDue instead of listing asking", () => {
    const asking = 45;
    const allIn = 55.32;
    expect(
      checkoutTicketUnitPrice({
        resale: true,
        cost: 0,
        price: 0,
        listingAskingPrice: asking,
        am_pricing_object: {
          offerPrice: asking,
          serviceFee: 5,
          paymentProcessingFee: 5.32,
          totalDue: allIn,
        },
      }),
    ).toBe(allIn);
  });

  it("keeps resale all-in cart cost when it already matches pricing", () => {
    const allIn = 55.32;
    expect(
      checkoutTicketUnitPrice({
        resale: true,
        cost: allIn,
        listingAskingPrice: 45,
        am_pricing_object: {
          offerPrice: 45,
          serviceFee: 5,
          paymentProcessingFee: 5.32,
          totalDue: allIn,
        },
      }),
    ).toBe(allIn);
  });

  it("upgrades resale cost that equals asking to cart pricing totalDue", () => {
    const asking = 150;
    const allIn = 165.5;
    expect(
      checkoutTicketUnitPrice(
        {
          resale: true,
          cost: asking,
          listingAskingPrice: asking,
        },
        {
          am_pricing_objects: [
            {
              offerPrice: asking,
              serviceFee: 10,
              paymentProcessingFee: 5.5,
              totalDue: allIn,
            },
          ],
        },
      ),
    ).toBe(allIn);
  });

  it("bundles resale face with pricing fees when totalDue is only the asking price", () => {
    const face = 150;
    expect(
      checkoutTicketUnitPrice({
        resale: true,
        cost: face,
        listingAskingPrice: face,
        am_pricing_object: {
          offerPrice: face,
          serviceFee: 15,
          paymentProcessingFee: 5.09,
          taxPerTicket: 13.61,
          totalDue: face,
        },
      }),
    ).toBe(183.7);
  });

  it("splits cart-level fees across resale seats for the checkout subtitle", () => {
    const face = 150;
    const cart = {
      total: 367.4,
      serviceFee: 30,
      processingFee: 10.18,
      salesTax: 27.22,
      tickets: [
        { resale: true, cost: face },
        { resale: true, cost: face },
      ],
      am_pricing_objects: [{ offerPrice: face, totalDue: face }],
    };
    expect(
      checkoutTicketUnitPrice(cart.tickets[0], {
        am_pricing_objects: cart.am_pricing_objects,
        feeCart: cart,
      }),
    ).toBe(183.7);
  });
});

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

  it("counts facility fee when ticket cost omits facility but pricing level has fee", () => {
    const ticketCost = 30.74;
    const tickets = [
      { cost: ticketCost, offer: { name: "Standard Admission" } },
      { cost: ticketCost, offer: { name: "Standard Admission" } },
    ];
    const am_pricing_objects = [
      {
        id: 9187,
        name: "P2",
        offerPrice: 26,
        fee: 3,
        ticketFacilityFee: 3,
        serviceFee: 3.5,
        paymentProcessingFee: 1.24,
        ticketCostWithFees: 32.5,
        totalDue: 33.74,
      },
    ];
    expect(getPrimaryTicketFeeBreakdown(tickets, am_pricing_objects)).toMatchObject({
      facilityFee: 6,
      serviceFee: 7,
      processingFee: 2.48,
      groups: [{ unitPrice: 26, quantity: 2, subtotal: 52 }],
    });
  });

  it("includes facility fees in the breakdown totals", () => {
    const cost = 23.39;
    const tickets = [{ cost, offer: { name: "Standard Admission" } }];
    const am_pricing_objects = [
      {
        id: 1,
        offerPrice: 14.61,
        serviceFee: 5,
        facilityFee: 2,
        paymentProcessingFee: 1.78,
        totalDue: cost,
      },
    ];
    expect(getPrimaryTicketFeeBreakdown(tickets, am_pricing_objects)).toMatchObject({
      facilityFee: 2,
      serviceFee: 5,
      processingFee: 1.78,
    });
  });

  it("returns zero-priced groups for all-complimentary carts", () => {
    const tickets = [
      { cost: 0, offer: { freeOffer: true, name: "U6 Knights" } },
      { cost: 0, offer: { freeOffer: true, name: "U6 Knights" } },
    ];
    const am_pricing_objects = [
      {
        id: 1,
        offerPrice: 14.61,
        serviceFee: 5,
        paymentProcessingFee: 1.78,
        totalDue: 0,
      },
    ];
    expect(getPrimaryTicketFeeBreakdown(tickets, am_pricing_objects)).toMatchObject({
      serviceFee: 0,
      processingFee: 0,
      groups: [{ unitPrice: 0, quantity: 2, subtotal: 0 }],
    });
  });
});

describe("resolveCheckoutFeeLines", () => {
  it("infers facility from totalFees when fee fields are omitted", () => {
    const ticketCost = 32.2;
    const lines = resolveCheckoutFeeLines({
      tickets: [{ cost: ticketCost, PLName: "P2" }],
      am_pricing_objects: [
        {
          id: 9187,
          name: "P2",
          offerPrice: 27.54,
          serviceFee: 3.5,
          paymentProcessingFee: 1.24,
          totalFees: 7.74,
        },
      ],
    });
    expect(lines.facilityFee).toBe(3);
  });

  it("sums facility from merged pricing levels when itemization fails", () => {
    const ticketCost = 32.2;
    const lines = resolveCheckoutFeeLines({
      serviceFee: 7,
      processingFee: 2.32,
      tickets: [
        { cost: ticketCost, PLName: "P2" },
        { cost: ticketCost, PLName: "P2" },
      ],
      am_pricing_objects: [
        {
          id: 9187,
          name: "P2",
          offerPrice: 27.54,
          serviceFee: 3.5,
          paymentProcessingFee: 1.16,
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
    expect(lines.facilityFee).toBe(6);
  });
  it("uses $1 per voucher as the flex pack service fee when the cart omits it", () => {
    const lines = resolveCheckoutFeeLines(demoFlexPackCheckoutCart());
    expect(lines.serviceFee).toBe(4);
    expect(lines.processingFee).toBe(1.14);
  });

  it("uses packageWebsiteFeeSnapshot processing fee for flex pack carts", () => {
    const lines = resolveCheckoutFeeLines({
      flex_pack: { price: 63.39, gameTickets: 4 },
      processingFee: 3.74,
      packageWebsiteFeeSnapshot: { processingFee: 2.91 },
    });
    expect(lines.processingFee).toBe(2.91);
  });

  it("waives the flex pack voucher service fee when the pack is complimentary", () => {
    const lines = resolveCheckoutFeeLines(
      demoFlexPackCheckoutCart({
        processingFee: 0,
        flex_pack: { price: 0, gameTickets: 4 },
      }),
    );
    expect(lines.serviceFee).toBe(0);
  });

  it("reads facilityFee from the cart when objects do not itemize it", () => {
    const cost = 21.39;
    const lines = resolveCheckoutFeeLines({
      facilityFee: 3,
      tickets: [{ cost, offer: { name: "Standard Admission" } }],
      am_pricing_objects: [
        {
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          totalDue: cost,
        },
      ],
    });
    expect(lines.facilityFee).toBe(3);
  });
});