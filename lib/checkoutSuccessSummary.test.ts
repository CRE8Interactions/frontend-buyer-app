/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoFlexPackCheckoutCart, demoLiveCheckoutCart } from "@/lib/demo/fixtures";
import {
  readCheckoutLedgerSnapshot,
  saveCheckoutLedgerSnapshot,
} from "@/lib/checkoutLedger";
import {
  buildCheckoutSuccessSummaryRows,
  checkoutSuccessPaymentMethodLabel,
} from "@/lib/checkoutSuccessSummary";

describe("checkoutSuccessPaymentMethodLabel", () => {
  it("labels complimentary free orders", () => {
    expect(
      checkoutSuccessPaymentMethodLabel({
        paymentProcessor: "free",
        total: 0,
      }),
    ).toBe("Complimentary");
    expect(
      checkoutSuccessPaymentMethodLabel({
        paymentMethodType: "complimentary",
        total: 0,
      }),
    ).toBe("Complimentary");
  });

  it("formats card brand and last4 for paid orders", () => {
    expect(
      checkoutSuccessPaymentMethodLabel({
        cardBrand: "visa",
        last4: "4242",
        total: 40,
      }),
    ).toBe("Visa ending 4242");
    expect(
      checkoutSuccessPaymentMethodLabel({
        last4: "9999",
        total: 10,
      }),
    ).toBe("Card ending 9999");
  });

  it("uses paymentOption when paymentMethodType is null", () => {
    expect(
      checkoutSuccessPaymentMethodLabel({
        paymentOption: "card",
        total: 32.78,
      }),
    ).toBe("Card");
  });
});

describe("buildCheckoutSuccessSummaryRows", () => {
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

  it("includes Paid with, fee rows, and Total for a paid seated order", () => {
    const order = {
      total: 42.78,
      serviceFee: 5,
      processingFee: 1.78,
      salesTax: 0,
      tickets: [{ cost: 18, sectionName: "H" }, { cost: 18, sectionName: "H" }],
    };
    const rows = buildCheckoutSuccessSummaryRows(order);
    expect(rows[0]).toEqual({ label: "Paid with", value: "Card" });
    expect(rows.find((r) => r.label === "Total")).toEqual({
      label: "Total",
      value: "$42.78",
      strong: true,
    });
    expect(rows.some((r) => r.label.startsWith("Tickets:"))).toBe(true);
  });

  it("uses ledger snapshot after reload for itemized ticket lines", () => {
    const intentId = "pi_success_reload";
    const snapshot = demoLiveCheckoutCart({
      total: 42.78,
      salesTax: 0,
      tickets: [
        { cost: 21.39, offer: { name: "Standard" } },
        { cost: 21.39, offer: { name: "Standard" } },
      ],
      am_pricing_objects: [
        {
          id: 1,
          offerPrice: 14.61,
          serviceFee: 5,
          paymentProcessingFee: 1.78,
          taxPerTicket: 0,
          totalDue: 21.39,
        },
      ],
    });
    saveCheckoutLedgerSnapshot(intentId, snapshot);
    const skinnyOrder = {
      total: 42.78,
      salesTax: 0,
      tickets: [{}, {}],
    };
    const ticketRow = buildCheckoutSuccessSummaryRows(
      skinnyOrder,
      intentId,
    ).find((r) => r.label.startsWith("Tickets:"));
    expect(ticketRow?.label).toBe("Tickets: $14.61 × 2");
    expect(readCheckoutLedgerSnapshot(intentId)?.tickets?.length).toBe(2);
  });

  it("shows flex pack service fee as $1 per voucher", () => {
    const rows = buildCheckoutSuccessSummaryRows({
      ...demoFlexPackCheckoutCart(),
      total: 30.14,
      processingFee: 1.14,
      salesTax: 0,
    } as Record<string, unknown>);
    expect(rows.find((r) => r.label.startsWith("Vouchers:"))?.label).toBe(
      "Vouchers: $6.25 × 4",
    );
    expect(rows.find((r) => r.label === "Service Fee")?.value).toBe("$4.00");
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$1.14");
    expect(rows.find((r) => r.label === "Tax")?.value).toBe("$0.00");
  });

  it("shows complimentary breakdown with zero fees", () => {
    const rows = buildCheckoutSuccessSummaryRows({
      paymentProcessor: "free",
      total: 0,
      salesTax: 0,
      tickets: [
        { cost: 0, offer: { freeOffer: true } },
        { cost: 0, offer: { freeOffer: true } },
      ],
    });
    expect(rows.find((r) => r.label === "Paid with")?.value).toBe(
      "Complimentary",
    );
    expect(rows.find((r) => r.label === "Processing Fee")?.value).toBe("$0.00");
    expect(rows.find((r) => r.label === "Total")?.value).toBe("$0.00");
  });
});