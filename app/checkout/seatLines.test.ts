import { describe, expect, it } from "vitest";
import { demoCheckoutSeatTicket } from "@/lib/demo/fixtures";
import { seatLinesOf } from "./seatLines";

describe("seatLinesOf", () => {
  it("groups adjacent seats in the same row into one line", () => {
    const lines = seatLinesOf([
      demoCheckoutSeatTicket({ seatNumber: "10" }),
      demoCheckoutSeatTicket({ seatNumber: "11" }),
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].title).toMatch(/Sec 105 · Row J · Seats 10–11/);
    expect(lines[0].amount).toBe(50);
    expect(lines[0].note).toMatch(/2 seats × \$25\.00/);
  });

  it("uses the resale asking price when no all-in pricing is available", () => {
    const lines = seatLinesOf([
      demoCheckoutSeatTicket({
        cost: 0,
        price: 0,
        resale: true,
        listingAskingPrice: 45,
      }),
      demoCheckoutSeatTicket({
        seatNumber: "11",
        cost: 0,
        price: 0,
        resale: true,
        listingAskingPrice: 45,
      }),
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].note).toMatch(/2 seats × \$45\.00/);
    expect(lines[0].amount).toBe(90);
  });

  it("uses resale all-in per seat on the seat line when pricing objects include totalDue", () => {
    const asking = 45;
    const allIn = 55.32;
    const pricing = {
      offerPrice: asking,
      serviceFee: 5,
      paymentProcessingFee: 5.32,
      totalDue: allIn,
    };
    const lines = seatLinesOf(
      [
        demoCheckoutSeatTicket({
          cost: 0,
          price: 0,
          resale: true,
          listingAskingPrice: asking,
          am_pricing_object: pricing,
        }),
        demoCheckoutSeatTicket({
          seatNumber: "11",
          cost: 0,
          price: 0,
          resale: true,
          listingAskingPrice: asking,
          am_pricing_object: pricing,
        }),
      ],
      { am_pricing_objects: [pricing] },
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].note).toMatch(/2 seats × \$55\.32/);
    expect(lines[0].amount).toBeCloseTo(allIn * 2, 2);
  });

  it("adds one line per general-admission bucket", () => {
    const lines = seatLinesOf([
      demoCheckoutSeatTicket({
        generalAdmission: true,
        sectionName: "Floor",
        cost: 30,
      }),
      demoCheckoutSeatTicket({
        generalAdmission: true,
        sectionName: "Floor",
        cost: 30,
      }),
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].title).toBe("Floor");
    expect(lines[0].amount).toBe(60);
  });

  it("keeps a zero price when the ticket has no amount", () => {
    const lines = seatLinesOf([
      demoCheckoutSeatTicket({ cost: 0, price: 0 }),
    ]);
    expect(lines[0].note).toMatch(/1 seat × \$0\.00/);
    expect(lines[0].amount).toBe(0);
  });
});
