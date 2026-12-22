import { describe, expect, it } from "vitest";
import { ticketGroupUnitPrice } from "./ticketGroupUnitPrice";

describe("ticketGroupUnitPrice", () => {
  it("returns 0 for complimentary offers even when the API price is non-zero", () => {
    expect(
      ticketGroupUnitPrice({
        price: 2.87,
        offer: { freeOffer: true, name: "U6 Pre-Novice Knights" },
      } as never),
    ).toBe(0);
  });

  it("returns the listed price for paid offers", () => {
    expect(
      ticketGroupUnitPrice({
        price: 2.87,
        offer: { freeOffer: false, name: "Standard" },
      } as never),
    ).toBe(2.87);
  });
});