import { describe, expect, it } from "vitest";
import {
  packageAddedFeeLines,
  packageFeesAreAddedOnTop,
  previewPackageCharge,
} from "./packagePrice";

const nmsuSeatFees = {
  serviceFeeMode: "per-seat",
  serviceFeePerSeat: 30,
  flatServiceFee: null,
  taxPerSeat: 0,
  facilityFeePerSeat: 0,
  chargebackProtectionFeePerSeat: 0,
  processingFeePerSeat: 8.24,
};

const nmsuCustomFees = [
  { id: 26, name: "Henson Excellence Fund", option: "amount", amount: 250 },
  { id: 23, name: "NMSU - Handling Fee", option: "amount", amount: 10 },
];

describe("previewPackageCharge", () => {
  it("adds the season package fee and custom fees on top of the ticket price", () => {
    const charge = previewPackageCharge({
      ticketSubtotal: 273.75,
      seatCount: 1,
      seatFees: nmsuSeatFees,
      customFees: nmsuCustomFees,
    });

    expect(charge.subtotal).toBe(273.75);
    expect(charge.serviceFee).toBe(30);
    expect(charge.customFeeTotal).toBe(260);
    expect(charge.processingFee).toBe(16.65);
    expect(charge.total).toBe(580.4);
    expect(packageAddedFeeLines(charge).map((line) => line.name)).toEqual([
      "Season package fee",
      "Henson Excellence Fund",
      "NMSU - Handling Fee",
    ]);
  });

  it("treats chargeback protection as a fee added on top of the ticket price", () => {
    const eventPackage = {
      websiteSeatFees: { chargebackProtectionFeePerSeat: 1.5 },
    };
    const charge = previewPackageCharge({
      ticketSubtotal: 100,
      seatCount: 1,
      seatFees: eventPackage.websiteSeatFees,
      customFees: [],
    });

    expect(packageFeesAreAddedOnTop(eventPackage)).toBe(true);
    expect(packageAddedFeeLines(charge).map((line) => line.name)).toEqual(["Chargeback protection"]);
  });
});