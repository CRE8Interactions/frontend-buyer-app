import { describe, expect, it } from "vitest";
import {
  formatReceiptPaidAt,
  normalizeOrderByPaymentIntentPayload,
  orderPaidInstant,
} from "./receipt";

describe("receipt paid date", () => {
  it("unwraps nested order payloads", () => {
    const inner = { orderId: "1", createdAt: "2026-12-31T18:00:00.000Z" };
    expect(normalizeOrderByPaymentIntentPayload({ order: inner })).toEqual(inner);
    expect(normalizeOrderByPaymentIntentPayload({ data: inner })).toEqual(inner);
  });

  it("reads createdAt and formats for the receipt", () => {
    const order = { createdAt: "2026-12-31T23:00:00.000Z" };
    expect(orderPaidInstant(order)?.toISOString()).toBe(
      "2026-12-31T23:00:00.000Z",
    );
    const ny = formatReceiptPaidAt(order, { timeZone: "America/New_York" });
    expect(ny).toMatch(/Dec 31, 2026/);
    expect(ny).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it("uses fallback when the order has no timestamp", () => {
    const fallback = new Date("2026-06-15T12:00:00.000Z");
    expect(formatReceiptPaidAt({}, { fallback })).toMatch(/Jun 15, 2026/);
  });

  it("accepts API venue abbreviations like EDT", () => {
    const order = { createdAt: "2026-12-31T23:00:00.000Z" };
    expect(() =>
      formatReceiptPaidAt(order, {
        event: { venue: { timezone: "EDT" } },
      }),
    ).not.toThrow();
    expect(
      formatReceiptPaidAt(order, { timeZone: "EDT" }),
    ).toMatch(/Dec 31, 2026/);
  });
});