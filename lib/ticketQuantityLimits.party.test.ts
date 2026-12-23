import { describe, expect, it } from "vitest";
import {
  clampQuantity,
  DEFAULT_SEATED_TICKET_LIMIT,
  limitsFromGaTier,
  countSeatedTicketsOnOffer,
  limitsFromTicketGroup,
  offerSelectionKey,
  offerDetailRestrictionLabel,
  seatedOfferDropdownDisabledHint,
  seatedOfferOrderRestrictionLabel,
  seatedOfferSwitchAllowed,
  seatedPerOfferCheckoutRestriction,
  selectedSeatedPerOfferValid,
  offerRestrictionLimits,
  partyQuantityChoices,
  quantitiesForLimits,
  quantityIsAllowed,
  quantityLimits,
  quantityRestrictionLabel,
  seatedOfferRowRestrictionLabel,
  selectionPaneRestrictionLabel,
  selectionPaneTicketLimit,
  ticketQuantityCap,
  ticketQuantityOptions,
  validQuantityOptions,
} from "@/lib/ticketQuantityLimits";

const oneThrough = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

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
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2, 4]);
  });

  it("lists 2 through 5 when min and max are set and multiple-of is off", () => {
    const groups = [{ offer: { minQuantity: 2, maxQuantity: 5 } }];
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2, 3, 4, 5]);
  });

  it("lists only 2 and 4 when min, max, and multiple-of are all 2 (legacy custom limits)", () => {
    const groups = [
      {
        offer: {
          minQuantity: 2,
          maxQuantity: 4,
          multipleOf: 2,
        },
      },
    ];
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2, 4]);
    const limits = quantityLimits(
      { minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
      { defaultMax: 50 },
    );
    expect(quantitiesForLimits(limits)).toEqual([2, 4]);
    expect(quantityIsAllowed(2, limits)).toBe(true);
    expect(quantityIsAllowed(3, limits)).toBe(false);
    expect(quantityIsAllowed(4, limits)).toBe(true);
    expect(quantityIsAllowed(6, limits)).toBe(false);
  });

  it("lists 2 through 5 when minimum is 2 and maximum is 5 with no multiple-of", () => {
    const groups = [{ offer: { minQuantity: 2, maxQuantity: 5 } }];
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2, 3, 4, 5]);
  });

  it("lists 2 and 4 only when minimum is 2, multiple-of is 4, and event cap is 5", () => {
    const groups = [{ offer: { minQuantity: 2, multipleOf: 4 } }];
    expect(partyQuantityChoices(5, groups, 5)).toEqual([2, 4]);
  });

  it("steps by multiple-of without including 1 when only a step is set", () => {
    const groups = [{ offer: { multipleOf: 4 } }];
    expect(partyQuantityChoices(8, groups, 50)).toEqual([4, 8]);
  });

  it("lists every step up to the cap when no ticket type is filtered", () => {
    expect(partyQuantityChoices(8, [], 3)).toEqual([]);
  });

  it("lists only the exact amount when the offer uses exact limits", () => {
    const offer = { limit: 2 };
    const groups = [{ offer }];
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2]);
    const limits = quantityLimits(offer, { defaultMax: 50 });
    expect(validQuantityOptions(offer, { defaultMax: 50 })).toEqual([2]);
    expect(quantitiesForLimits(limits)).toEqual([2]);
    expect(quantityIsAllowed(1, limits)).toBe(false);
    expect(quantityIsAllowed(2, limits)).toBe(true);
    expect(quantityIsAllowed(3, limits)).toBe(false);
    expect(clampQuantity(1, limits)).toBe(2);
    expect(clampQuantity(5, limits)).toBe(2);
    expect(quantityRestrictionLabel(limits)).toBe("2 per order");
    expect(seatedOfferRowRestrictionLabel(offer)).toBe("Exact of 2");
    expect(offerRestrictionLimits(offer, limits)).toEqual({
      min: 2,
      max: 2,
      step: 1,
      valid: true,
    });
  });

  it("marks exact limits unpurchasable when inventory is below the required amount", () => {
    const offer = { limit: 2 };
    const limits = quantityLimits(offer, { available: 1, defaultMax: 50 });
    expect(limits.valid).toBe(false);
    expect(validQuantityOptions(offer, { available: 1, defaultMax: 50 })).toEqual(
      [],
    );
    expect(quantitiesForLimits(limits)).toEqual([]);
    expect(offerRestrictionLimits(offer, limits)).toEqual({
      min: 2,
      max: 2,
      step: 1,
      valid: true,
    });
  });
});

describe("event global ticket limit", () => {
  const globalLimit = 19;
  const seatedDefault = 50;
  const unconstrainedGroups = [{ offer: { name: "Standard admission" } }];

  it("enforces admin global limit 19 on the quantity dropdown and map stepper", () => {
    expect(ticketQuantityOptions(globalLimit, [], seatedDefault)).toEqual(
      oneThrough(19),
    );
    expect(
      partyQuantityChoices(globalLimit, unconstrainedGroups, seatedDefault),
    ).toEqual(oneThrough(19));
    expect(
      validQuantityOptions(null, {
        defaultMax: seatedDefault,
        globalMax: globalLimit,
      }),
    ).toEqual(oneThrough(19));
    const row = {
      offer: { name: "Club" },
      seatIds: oneThrough(30).map((n) => `seat-${n}`),
    };
    expect(quantitiesForLimits(limitsFromTicketGroup(row, globalLimit))).toEqual(
      oneThrough(19),
    );
    expect(selectionPaneRestrictionLabel(globalLimit, [row])).toBe(
      "1–19 per order",
    );
    expect(quantityIsAllowed(19, limitsFromTicketGroup(row, globalLimit))).toBe(
      true,
    );
    expect(quantityIsAllowed(20, limitsFromTicketGroup(row, globalLimit))).toBe(
      false,
    );
  });

  it("lists 1 through 19 when every offer follows the event cap and has no tighter max", () => {
    expect(ticketQuantityOptions(globalLimit, [], seatedDefault)).toEqual(
      oneThrough(19),
    );
    const groups = [{ offer: { name: "Standard admission" } }];
    expect(
      partyQuantityChoices(globalLimit, groups, seatedDefault),
    ).toEqual(oneThrough(19));
    expect(ticketQuantityCap(globalLimit, groups, seatedDefault)).toBe(19);
    expect(selectionPaneTicketLimit(globalLimit, groups)).toBe(19);
  });

  it("caps stepper and picker quantities at the global limit on the map pane", () => {
    const row = {
      offer: { name: "Club" },
      seatIds: oneThrough(30).map((n) => `seat-${n}`),
    };
    const limits = limitsFromTicketGroup(row, globalLimit);
    expect(limits).toEqual({ min: 1, max: 19, step: 1, valid: true });
    expect(quantitiesForLimits(limits)).toEqual(oneThrough(19));
    expect(quantityIsAllowed(19, limits)).toBe(true);
    expect(quantityIsAllowed(20, limits)).toBe(false);
    expect(clampQuantity(25, limits)).toBe(19);
    expect(selectionPaneRestrictionLabel(globalLimit, [row])).toBe(
      "1–19 per order",
    );
    const limitsWithGlobal = quantityLimits(null, {
      defaultMax: seatedDefault,
      globalMax: globalLimit,
    });
    expect(validQuantityOptions(null, {
      defaultMax: seatedDefault,
      globalMax: globalLimit,
    })).toEqual(oneThrough(19));
    expect(limitsWithGlobal.max).toBe(19);
  });

  it("uses row inventory when it is below the global limit", () => {
    const row = {
      offer: { name: "Club" },
      seatIds: ["a", "b", "c"],
    };
    const limits = limitsFromTicketGroup(row, globalLimit);
    expect(limits.max).toBe(3);
    expect(quantitiesForLimits(limits)).toEqual([1, 2, 3]);
    expect(quantityIsAllowed(19, limits)).toBe(false);
  });
});

describe("custom limits exact amount", () => {
  const offer = { limit: 2 };
  const groups = [{ offer }];

  it("allows only 2 tickets in the party dropdown and stepper", () => {
    expect(partyQuantityChoices(19, groups, 50)).toEqual([2]);
    const limits = quantityLimits(offer, { defaultMax: 50, globalMax: 19 });
    expect(validQuantityOptions(offer, { defaultMax: 50 })).toEqual([2]);
    expect(quantitiesForLimits(limits)).toEqual([2]);
    expect(quantityIsAllowed(1, limits)).toBe(false);
    expect(quantityIsAllowed(2, limits)).toBe(true);
    expect(quantityIsAllowed(3, limits)).toBe(false);
    expect(clampQuantity(5, limits)).toBe(2);
    expect(quantityRestrictionLabel(limits)).toBe("2 per order");
    expect(seatedOfferRowRestrictionLabel(offer)).toBe("Exact of 2");
    expect(offerRestrictionLimits(offer, limits)).toEqual({
      min: 2,
      max: 2,
      step: 1,
      valid: true,
    });
    const row = {
      offer,
      seatIds: oneThrough(14).map((n) => `seat-${n}`),
    };
    expect(selectionPaneRestrictionLabel(19, [row])).toBe("2 per order");
    expect(quantitiesForLimits(limitsFromTicketGroup(row, 19))).toEqual([2]);
  });
});

describe("custom limits none", () => {
  const offer = {};
  const groups = [{ offer }];

  it("falls back to 1 through the seated default when no min, max, or multiple-of is set", () => {
    expect(
      partyQuantityChoices(null, groups, DEFAULT_SEATED_TICKET_LIMIT),
    ).toEqual(oneThrough(DEFAULT_SEATED_TICKET_LIMIT));
    const limits = quantityLimits(offer, {
      defaultMax: DEFAULT_SEATED_TICKET_LIMIT,
    });
    expect(validQuantityOptions(offer, {
      defaultMax: DEFAULT_SEATED_TICKET_LIMIT,
    })).toEqual(oneThrough(DEFAULT_SEATED_TICKET_LIMIT));
    expect(quantityRestrictionLabel(limits)).toBe(
      `1–${DEFAULT_SEATED_TICKET_LIMIT} per order`,
    );
    expect(seatedOfferRowRestrictionLabel(offer)).toBeNull();
    expect(quantityIsAllowed(1, limits)).toBe(true);
    expect(quantityIsAllowed(3, limits)).toBe(true);
  });
});

describe("custom limits with minimum only", () => {
  const offer = { minQuantity: 3 };
  const groups = [{ offer }];
  const eventLimit = 19;
  const threeThrough = (last: number) =>
    Array.from({ length: last - 2 }, (_, i) => i + 3);

  it("lists 3 through 19 when the global event cap is 19", () => {
    expect(partyQuantityChoices(eventLimit, groups, 50)).toEqual(
      threeThrough(19),
    );
    const limits = quantityLimits(offer, {
      defaultMax: 50,
      globalMax: eventLimit,
    });
    expect(
      validQuantityOptions(offer, { defaultMax: 50, globalMax: eventLimit }),
    ).toEqual(threeThrough(19));
    expect(quantitiesForLimits(limits)).toEqual(threeThrough(19));
    expect(quantityIsAllowed(2, limits)).toBe(false);
    expect(quantityIsAllowed(3, limits)).toBe(true);
    expect(quantityIsAllowed(19, limits)).toBe(true);
    expect(quantityIsAllowed(20, limits)).toBe(false);
    expect(clampQuantity(1, limits)).toBe(3);
    expect(quantityRestrictionLabel(limits)).toBe("3–19 per order");
    expect(seatedOfferRowRestrictionLabel(offer)).toBe("Minimum of 3");
  });

  it("caps the map stepper at consecutive row inventory above the minimum", () => {
    const row = {
      offer,
      seatIds: oneThrough(14).map((n) => `seat-${n}`),
    };
    const limits = limitsFromTicketGroup(row, eventLimit);
    expect(quantitiesForLimits(limits)).toEqual(threeThrough(14));
    expect(quantityIsAllowed(19, limits)).toBe(false);
    expect(clampQuantity(20, limits)).toBe(14);
    expect(selectionPaneRestrictionLabel(eventLimit, [row])).toBe(
      "3–14 per order",
    );
  });
});

describe("custom limits with minimum and maximum only", () => {
  const offer = { minQuantity: 2, maxQuantity: 5 };
  const groups = [{ offer }];

  it("lists 2 through 5 in the party dropdown and stepper when multiple-of is off", () => {
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2, 3, 4, 5]);
    const limits = quantityLimits(offer, { defaultMax: 50 });
    expect(validQuantityOptions(offer, { defaultMax: 50 })).toEqual([2, 3, 4, 5]);
    expect(quantitiesForLimits(limits)).toEqual([2, 3, 4, 5]);
    expect(quantityIsAllowed(1, limits)).toBe(false);
    expect(quantityIsAllowed(2, limits)).toBe(true);
    expect(quantityIsAllowed(3, limits)).toBe(true);
    expect(quantityIsAllowed(5, limits)).toBe(true);
    expect(quantityIsAllowed(6, limits)).toBe(false);
    expect(clampQuantity(1, limits)).toBe(2);
    expect(clampQuantity(7, limits)).toBe(5);
    expect(quantityRestrictionLabel(limits)).toBe("2–5 per order");
    expect(seatedOfferRowRestrictionLabel(offer)).toBe("Minimum of 2");
    const row = {
      offer,
      seatIds: oneThrough(10).map((n) => `seat-${n}`),
    };
    expect(selectionPaneRestrictionLabel(null, [row])).toBe("2–5 per order");
  });
});

describe("custom limits with multiple-of only", () => {
  const offer = { multipleOf: 2 };
  const groups = [{ offer }];
  const eventLimit = 19;
  const evenThrough = (last: number) =>
    Array.from({ length: last / 2 }, (_, i) => (i + 1) * 2);

  it("lists even quantities through 18 when the global event cap is 19", () => {
    expect(partyQuantityChoices(eventLimit, groups, 50)).toEqual(
      evenThrough(18),
    );
    const limits = quantityLimits(offer, {
      defaultMax: 50,
      globalMax: eventLimit,
    });
    expect(
      validQuantityOptions(offer, { defaultMax: 50, globalMax: eventLimit }),
    ).toEqual(evenThrough(18));
    expect(quantitiesForLimits(limits)).toEqual(evenThrough(18));
    expect(quantityIsAllowed(18, limits)).toBe(true);
    expect(quantityIsAllowed(19, limits)).toBe(false);
    expect(quantityRestrictionLabel(limits)).toBe(
      "1–18 per order · Increments of 2",
    );
  });

  it("caps the map stepper at consecutive row inventory in steps of 2", () => {
    const row = {
      offer,
      seatIds: oneThrough(14).map((n) => `seat-${n}`),
    };
    const limits = limitsFromTicketGroup(row, eventLimit);
    expect(quantitiesForLimits(limits)).toEqual(evenThrough(14));
    expect(quantityIsAllowed(16, limits)).toBe(false);
    expect(clampQuantity(15, limits)).toBe(14);
    expect(selectionPaneRestrictionLabel(eventLimit, [row])).toBe(
      "1–14 per order",
    );
    expect(quantityRestrictionLabel(limits)).toBe(
      "1–14 per order · Increments of 2",
    );
  });
});

describe("custom limits with minimum and multiple-of", () => {
  const offer = { minQuantity: 2, multipleOf: 4 };
  const groups = [{ offer }];
  const eventLimit = 19;

  it("lists 2, 4, 8, 12, and 16 when the global event cap is 19", () => {
    expect(partyQuantityChoices(eventLimit, groups, 50)).toEqual([
      2, 4, 8, 12, 16,
    ]);
    const limits = quantityLimits(offer, {
      defaultMax: 50,
      globalMax: eventLimit,
    });
    expect(
      validQuantityOptions(offer, { defaultMax: 50, globalMax: eventLimit }),
    ).toEqual([2, 4, 8, 12, 16]);
    expect(quantitiesForLimits(limits)).toEqual([2, 4, 8, 12, 16]);
    expect(quantityIsAllowed(16, limits)).toBe(true);
    expect(quantityIsAllowed(20, limits)).toBe(false);
    expect(quantityRestrictionLabel(limits)).toBe(
      "2–16 per order · Increments of 4",
    );
  });

  it("caps the map stepper at consecutive row inventory with increments of 4", () => {
    const row = {
      offer,
      seatIds: oneThrough(8).map((n) => `seat-${n}`),
    };
    const limits = limitsFromTicketGroup(row, eventLimit);
    expect(quantitiesForLimits(limits)).toEqual([2, 4, 8]);
    expect(quantityIsAllowed(12, limits)).toBe(false);
    expect(clampQuantity(10, limits)).toBe(8);
    expect(selectionPaneRestrictionLabel(eventLimit, [row])).toBe(
      "2–8 per order",
    );
    expect(quantityRestrictionLabel(limits)).toBe(
      "2–8 per order · Increments of 4",
    );
  });
});

describe("custom limits with minimum, maximum, and multiple-of", () => {
  const offer = { minQuantity: 2, maxQuantity: 4, multipleOf: 2 };
  const groups = [{ offer }];

  it("lists only 2 and 4 in the party dropdown and stepper with increment copy", () => {
    expect(partyQuantityChoices(8, groups, 50)).toEqual([2, 4]);
    const limits = quantityLimits(offer, { defaultMax: 50 });
    expect(validQuantityOptions(offer, { defaultMax: 50 })).toEqual([2, 4]);
    expect(quantitiesForLimits(limits)).toEqual([2, 4]);
    expect(quantityIsAllowed(1, limits)).toBe(false);
    expect(quantityIsAllowed(2, limits)).toBe(true);
    expect(quantityIsAllowed(3, limits)).toBe(false);
    expect(quantityIsAllowed(4, limits)).toBe(true);
    expect(clampQuantity(3, limits)).toBe(2);
    expect(clampQuantity(5, limits)).toBe(4);
    expect(quantityRestrictionLabel(limits)).toBe(
      "2–4 per order · Increments of 2",
    );
    const row = {
      offer,
      seatIds: oneThrough(10).map((n) => `seat-${n}`),
    };
    expect(selectionPaneRestrictionLabel(null, [row])).toBe(
      "2–4 per order",
    );
  });
});

describe("default seated ticket limit", () => {
  const unconstrainedOffer = {};
  const groups = [{ offer: unconstrainedOffer }];

  it("lists 1 through 50 when the offer and event set no max quantity", () => {
    expect(ticketQuantityOptions(null, groups, DEFAULT_SEATED_TICKET_LIMIT)).toEqual(
      oneThrough(DEFAULT_SEATED_TICKET_LIMIT),
    );
    expect(
      partyQuantityChoices(null, groups, DEFAULT_SEATED_TICKET_LIMIT),
    ).toEqual(oneThrough(DEFAULT_SEATED_TICKET_LIMIT));
    expect(ticketQuantityCap(null, groups, DEFAULT_SEATED_TICKET_LIMIT)).toBe(
      DEFAULT_SEATED_TICKET_LIMIT,
    );
    expect(selectionPaneTicketLimit(null, groups)).toBe(
      DEFAULT_SEATED_TICKET_LIMIT,
    );
  });

  it("uses the seated default for picker and listing limits on an unconstrained offer", () => {
    const limits = quantityLimits(unconstrainedOffer, {
      defaultMax: DEFAULT_SEATED_TICKET_LIMIT,
    });
    expect(limits).toEqual({
      min: 1,
      max: DEFAULT_SEATED_TICKET_LIMIT,
      step: 1,
      valid: true,
    });
    expect(
      validQuantityOptions(unconstrainedOffer, {
        defaultMax: DEFAULT_SEATED_TICKET_LIMIT,
      }),
    ).toEqual(oneThrough(DEFAULT_SEATED_TICKET_LIMIT));
    expect(quantityIsAllowed(50, limits)).toBe(true);
    expect(quantityIsAllowed(51, limits)).toBe(false);
    expect(clampQuantity(99, limits)).toBe(DEFAULT_SEATED_TICKET_LIMIT);

    const row = {
      offer: unconstrainedOffer,
      seatIds: oneThrough(60).map((n) => `seat-${n}`),
    };
    const rowLimits = limitsFromTicketGroup(row);
    expect(rowLimits.max).toBe(DEFAULT_SEATED_TICKET_LIMIT);
    expect(selectionPaneRestrictionLabel(null, [row])).toBe(
      `1–${DEFAULT_SEATED_TICKET_LIMIT} per order`,
    );
  });
});

describe("quantityRestrictionLabel", () => {
  it("appends increment copy when purchases must be in multiples", () => {
    expect(
      quantityRestrictionLabel({ min: 2, max: 4, step: 2, valid: true }),
    ).toBe("2–4 per order · Increments of 2");
  });
});

describe("limitsFromGaTier", () => {
  it("uses tier inventory instead of only the lead ticket group's row count", () => {
    const lead = {
      GA: true,
      availableCount: 1,
      listing: { quantity: 1 },
      offer: { name: "Standard" },
    };
    const limits = limitsFromGaTier(
      { cartGroup: lead, available: 48 },
      DEFAULT_SEATED_TICKET_LIMIT,
    );
    expect(limits.max).toBeGreaterThan(1);
    expect(quantityIsAllowed(4, limits)).toBe(true);
  });
});

describe("limitsFromTicketGroup GA", () => {
  it("does not lock quantity to resale listing.quantity on GA groups", () => {
    const group = {
      GA: true,
      availableCount: 48,
      listing: { quantity: 1 },
      offer: { name: "Standard" },
    };
    const limits = limitsFromTicketGroup(group, DEFAULT_SEATED_TICKET_LIMIT);
    expect(limits.max).toBeGreaterThan(1);
    expect(quantityIsAllowed(4, limits)).toBe(true);
  });
});

describe("offerDetailRestrictionLabel", () => {
  it("matches seated and GA offer limit copy", () => {
    const group = { offer: { limit: 2 }, GA: true };
    const limits = { min: 2, max: 2, step: 1, valid: true };
    expect(offerDetailRestrictionLabel(group, limits, 48)).toBe("Exact of 2");
    expect(
      offerDetailRestrictionLabel(group, limits, 48, null, {
        hideUnconstrainedGaDefault: true,
      }),
    ).toBe("Exact of 2");
  });

  it("caps configured min–max label to row stepper limits", () => {
    const group = { offer: { minQuantity: 2, maxQuantity: 6 } };
    const limits = { min: 2, max: 5, step: 1, valid: true };
    expect(offerDetailRestrictionLabel(group, limits, 5)).toBe(
      "2–5 per order",
    );
  });

  it("caps stepped label to row inventory", () => {
    const group = { offer: { minQuantity: 2, multipleOf: 4 } };
    const limits = { min: 2, max: 8, step: 4, valid: true };
    expect(offerDetailRestrictionLabel(group, limits, 8)).toBe(
      "2–8 per order · Increments of 4",
    );
  });
});

describe("seatedOfferDropdownDisabledHint", () => {
  const std2 = {
    offer: { id: "std2", name: "standard 2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
    seatId: "a",
  };
  const std = { offer: { id: "std", name: "Standard" }, seatId: "b" };

  it("uses limit copy for disabled restricted options", () => {
    const picked = [
      { ...std2, seatId: "6" },
      { ...std2, seatId: "7" },
    ];
    const atMax = [0, 1, 2, 3].map((n) => ({
      ...std2,
      seatId: String(5 + n),
    }));
    expect(
      seatedOfferSwitchAllowed(atMax, "9", { ...std2, seatId: "9" }),
    ).toBe(false);
    expect(
      seatedOfferDropdownDisabledHint(atMax, "9", { ...std2, seatId: "9" }),
    ).toBe("Limit already reached");
    expect(
      seatedOfferDropdownDisabledHint(
        picked,
        "8",
        { ...std2, seatId: "8" },
      ),
    ).toBe("");
  });
});

describe("seatedOfferOrderRestrictionLabel", () => {
  it("hides copy when the offer sets no quantity rules", () => {
    expect(
      seatedOfferOrderRestrictionLabel({ offer: { name: "Standard" } }),
    ).toBeNull();
    expect(
      seatedOfferOrderRestrictionLabel(
        { offer: { name: "Standard" } },
        19,
      ),
    ).toBeNull();
  });

  it("shows copy when the offer sets rules", () => {
    expect(
      seatedOfferOrderRestrictionLabel({
        offer: { limit: 2 },
      }),
    ).toBe("Exact of 2");
    expect(
      seatedOfferOrderRestrictionLabel({
        offer: { minQuantity: 2, maxQuantity: 5 },
      }),
    ).toBe("2–5 per order");
  });
});

describe("seated per-offer totals", () => {
  const pairOffer = {
    offer: { id: "pair", minQuantity: 2, maxQuantity: 2 },
    seatId: "a",
  };
  const stdOffer = {
    offer: { id: "std", minQuantity: 1, maxQuantity: 19 },
    seatId: "b",
  };

  it("counts seats on the same offer key", () => {
    const key = offerSelectionKey(pairOffer);
    const selected = [
      { ...pairOffer, seatId: "1" },
      { ...pairOffer, seatId: "2" },
      stdOffer,
    ];
    expect(countSeatedTicketsOnOffer(selected, key)).toBe(2);
    expect(countSeatedTicketsOnOffer(selected, key, "1")).toBe(1);
  });

  it("allows stepped offers when aggregate count can still reach a valid total", () => {
    const stepped = {
      offer: { id: "s2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
      seatId: "a",
    };
    const three = [0, 1, 2].map((n) => ({
      offer: { id: "std" },
      seatId: String(5 + n),
    }));
    expect(
      seatedOfferSwitchAllowed(three, "6", { ...stepped, seatId: "6" }),
    ).toBe(true);
    const allStepped = [
      { ...stepped, seatId: "5" },
      { ...stepped, seatId: "6" },
      { ...stepped, seatId: "7" },
    ];
    expect(
      seatedOfferSwitchAllowed(allStepped, "5", {
        ...stepped,
        seatId: "5",
      }),
    ).toBe(false);
    expect(selectedSeatedPerOfferValid(allStepped)).toBe(false);
  });

  it("allows exact-2 when enough seats are picked, not when only one seat is", () => {
    const oneSeat = [{ ...stdOffer, seatId: "1" }];
    expect(
      seatedOfferSwitchAllowed(oneSeat, "1", { ...pairOffer, seatId: "1" }),
    ).toBe(false);
    const twoStandard = [
      { ...stdOffer, seatId: "12" },
      { ...stdOffer, seatId: "13" },
    ];
    expect(
      seatedOfferSwitchAllowed(
        twoStandard,
        "13",
        { ...pairOffer, seatId: "13" },
      ),
    ).toBe(true);
    const fourStandard = [0, 1, 2, 3].map((n) => ({
      ...stdOffer,
      seatId: String(6 + n),
    }));
    expect(
      seatedOfferSwitchAllowed(
        fourStandard,
        "7",
        { ...pairOffer, seatId: "7" },
      ),
    ).toBe(true);
    const twoOnPair = [
      { ...pairOffer, seatId: "1" },
      { ...pairOffer, seatId: "2" },
    ];
    expect(
      seatedOfferSwitchAllowed(twoOnPair, "11", { ...pairOffer, seatId: "11" }),
    ).toBe(false);
  });

  it("requires exactly two seats on an exact-2 offer before checkout", () => {
    const oneOnPair = [{ ...pairOffer, seatId: "1" }];
    expect(selectedSeatedPerOfferValid(oneOnPair)).toBe(false);
    expect(seatedPerOfferCheckoutRestriction(oneOnPair)).toEqual({
      offerName: "This offer",
      restrictionLabel: "2 per order",
    });
    const named = [
      {
        offer: { id: "std2", name: "standard 2", limit: 2 },
        seatId: "1",
      },
    ];
    expect(seatedPerOfferCheckoutRestriction(named)).toEqual({
      offerName: "standard 2",
      restrictionLabel: "2 per order",
    });
    const twoOnPair = [
      { ...pairOffer, seatId: "1" },
      { ...pairOffer, seatId: "2" },
    ];
    expect(selectedSeatedPerOfferValid(twoOnPair)).toBe(true);
  });

  it("allows standard 2 on seat 8 when only seat 6 has it yet", () => {
    const std2 = {
      offer: { id: "std2", name: "standard 2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
      seatId: "a",
    };
    const std = { offer: { id: "std" }, seatId: "b" };
    const picked = [
      { ...std2, seatId: "6" },
      { ...std, seatId: "7" },
      { ...std, seatId: "8" },
    ];
    expect(
      seatedOfferSwitchAllowed(picked, "8", { ...std2, seatId: "8" }),
    ).toBe(true);
    expect(
      seatedOfferSwitchAllowed(picked, "7", { ...std2, seatId: "7" }),
    ).toBe(true);
  });

  it("allows standard 2 on middle seat when ends have it but total can reach two", () => {
    const std2 = {
      offer: { id: "std2", name: "standard 2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
      seatId: "a",
    };
    const std = { offer: { id: "std" }, seatId: "b" };
    const picked = [
      { ...std2, seatId: "6" },
      { ...std, seatId: "7" },
      { ...std2, seatId: "8" },
    ];
    expect(
      seatedOfferSwitchAllowed(picked, "7", { ...std2, seatId: "7" }),
    ).toBe(true);
    expect(selectedSeatedPerOfferValid(picked)).toBe(true);
  });

  it("disables standard 2 when order-wide count exceeds the offer max", () => {
    const std2 = {
      offer: { id: "std2", name: "standard 2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
      seatId: "a",
    };
    const picked = [5, 6, 7, 8, 9].map((n) => ({ ...std2, seatId: String(n) }));
    expect(selectedSeatedPerOfferValid(picked)).toBe(false);
    for (const seatId of ["5", "7", "9"]) {
      expect(
        seatedOfferSwitchAllowed(picked, seatId, { ...std2, seatId }),
      ).toBe(false);
      expect(
        seatedOfferDropdownDisabledHint(picked, seatId, { ...std2, seatId }),
      ).toBe("Limit already reached");
    }
  });

  it("keeps standard 2 enabled when this seat already uses it", () => {
    const std2 = {
      offer: { id: "std2", name: "standard 2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
      seatId: "a",
    };
    const std = { offer: { id: "std" }, seatId: "b" };
    const picked = [
      { ...std2, seatId: "6" },
      { ...std, seatId: "7" },
      { ...std2, seatId: "8" },
    ];
    expect(
      seatedOfferSwitchAllowed(picked, "8", { ...std2, seatId: "8" }),
    ).toBe(true);
    expect(
      seatedOfferSwitchAllowed(picked, "6", { ...std2, seatId: "6" }),
    ).toBe(true);
  });

  it("allows Standard while stepped offer is below minimum until checkout", () => {
    const std2 = {
      offer: { id: "std2", minQuantity: 2, maxQuantity: 4, multipleOf: 2 },
    };
    const std = { offer: { id: "std" } };
    const picked = [
      { ...std2, seatId: "5" },
      { ...std, seatId: "6" },
    ];
    expect(selectedSeatedPerOfferValid(picked)).toBe(false);
    expect(
      seatedOfferSwitchAllowed(picked, "6", { ...std, seatId: "6" }),
    ).toBe(true);
    expect(
      seatedOfferSwitchAllowed(picked, "6", { ...std2, seatId: "6" }),
    ).toBe(true);
    expect(
      seatedOfferSwitchAllowed(picked, "5", { ...std, seatId: "5" }),
    ).toBe(true);
  });

  it("validates exact-2 with limit field and mixed three-seat assignment", () => {
    const std2 = { offer: { id: "std2", limit: 2 }, seatId: "a" };
    const std = { offer: { id: "std" }, seatId: "b" };
    const mixed = [
      { ...std2, seatId: "10" },
      { ...std, seatId: "11" },
      { ...std2, seatId: "12" },
    ];
    expect(selectedSeatedPerOfferValid(mixed)).toBe(true);
    expect(
      seatedOfferSwitchAllowed(mixed, "11", { ...std2, seatId: "11" }),
    ).toBe(false);
    expect(
      seatedOfferSwitchAllowed(mixed, "10", { ...std, seatId: "10" }),
    ).toBe(true);
    expect(
      seatedOfferSwitchAllowed(mixed, "11", { ...std, seatId: "11" }),
    ).toBe(true);
    const allStd2 = [0, 1, 2].map((n) => ({
      ...std2,
      seatId: String(20 + n),
    }));
    expect(selectedSeatedPerOfferValid(allStd2)).toBe(false);
  });

  it("ignores GA rows when validating seated per-offer totals", () => {
    const ga = { GA: true, offer: { id: "ga" }, seatId: "ga-1", quantity: 5 };
    const twoOnPair = [
      { ...pairOffer, seatId: "1" },
      { ...pairOffer, seatId: "2" },
    ];
    expect(selectedSeatedPerOfferValid([ga, ...twoOnPair])).toBe(true);
  });

  it("passes when only unrestricted seated offers are selected", () => {
    const three = [0, 1, 2].map((n) => ({
      ...stdOffer,
      seatId: String(n),
    }));
    expect(selectedSeatedPerOfferValid(three)).toBe(true);
  });
});