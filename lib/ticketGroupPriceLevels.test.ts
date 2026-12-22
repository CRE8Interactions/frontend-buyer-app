import { describe, expect, it } from "vitest";
import type { TicketGroup } from "@/stores/filtersStore";
import { priceLevelsFromTicketGroups } from "./ticketGroupPriceLevels";

const seat = (overrides: Partial<TicketGroup>): TicketGroup =>
  ({
    GA: false,
    price: 40,
    availableCount: 2,
    ...overrides,
  }) as TicketGroup;

describe("priceLevelsFromTicketGroups", () => {
  it("counts complimentary inventory at $0 for the price slider", () => {
    const levels = priceLevelsFromTicketGroups([
      seat({ price: 42.5, offer: { freeOffer: true } as TicketGroup["offer"] }),
      seat({ price: 40, availableCount: 3 }),
    ]);
    expect(levels).toEqual([
      { price: 0, seats: 2 },
      { price: 40, seats: 3 },
    ]);
  });
});