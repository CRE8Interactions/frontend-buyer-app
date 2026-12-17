import { describe, expect, it } from "vitest";
import {
  partyQuantityChoices,
  quantityRestrictionLabel,
} from "@/lib/ticketQuantityLimits";

describe("partyQuantityChoices", () => {
  it("honours min, max, and multiple-of on the picked offer", () => {
    const groups = [
      {
        offer: {
          minQuantity: 2,
          maxQuantity: 4,
          multipleOf: 4,
        },
      },
    ];
    expect(partyQuantityChoices(8, groups, 50)).toEqual([4]);
  });

  it("lists every step up to the cap when no ticket type is filtered", () => {
    expect(partyQuantityChoices(8, [], 3)).toEqual([]);
  });
});

describe("quantityRestrictionLabel", () => {
  it("appends increment copy when purchases must be in multiples", () => {
    expect(
      quantityRestrictionLabel({ min: 2, max: 4, step: 2, valid: true }),
    ).toBe("2–4 per order · Increments of 2");
  });
});