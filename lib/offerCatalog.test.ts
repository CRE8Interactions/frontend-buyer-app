import { describe, expect, it } from "vitest";
import type { TicketGroup } from "@/stores/filtersStore";
import {
  filterCatalogGroups,
  groupsToGaTiers,
  isFanInventorySoldOut,
  parseTicketGroupInventory,
  sellableCount,
} from "@/lib/offerCatalog";

const gaGroup = (overrides: Partial<TicketGroup> & { offer?: TicketGroup["offer"] }): TicketGroup =>
  ({
    id: "g1",
    GA: true,
    availableCount: 10,
    price: 25,
    offer: { id: "o1", name: "Standard", isDefaultOffer: true },
    ...overrides,
  }) as TicketGroup;

describe("offerCatalog", () => {
  it("drops hidden and connected offers from inventory groups", () => {
    const groups = [
      gaGroup({ offer: { id: "a", name: "Open" } }),
      gaGroup({ id: "g2", offer: { id: "b", name: "Hidden", isHidden: true } }),
      gaGroup({ id: "g3", offer: { id: "c", name: "Bundle child", isConnectedOffer: true } }),
    ];
    expect(filterCatalogGroups(groups)).toHaveLength(1);
    expect(filterCatalogGroups(groups)[0].offer?.name).toBe("Open");
  });

  it("treats resale listings as in stock when the API clears soldout", () => {
    const resale = gaGroup({ id: "r1", resale: true, listing: { id: 99 } });
    expect(parseTicketGroupInventory({ soldout: false, ticketGroups: [resale] }).soldOut).toBe(false);
    expect(isFanInventorySoldOut({ soldout: false, ticketGroups: [resale] })).toBe(false);
    expect(parseTicketGroupInventory({ soldout: true, ticketGroups: [] }).soldOut).toBe(true);
  });

  it("clears ticket groups when inventory is scheduled or sold out", () => {
    const payload = {
      isScheduled: true,
      scheduledTime: "2026-08-01T18:00:00.000Z",
      soldout: false,
      ticketGroups: [gaGroup({})],
    };
    const scheduled = parseTicketGroupInventory(payload);
    expect(scheduled.scheduled).toBe(true);
    expect(scheduled.groups).toEqual([]);

    const sold = parseTicketGroupInventory({ soldout: true, ticketGroups: [gaGroup({})] });
    expect(sold.soldOut).toBe(true);
    expect(sold.groups).toEqual([]);
  });

  it("maps GA groups to live, locked, and sold-out tiers", () => {
    const tiers = groupsToGaTiers(
      [
        gaGroup({ availableCount: 5, offer: { id: "live", name: "General" } }),
        gaGroup({
          id: "g2",
          availableCount: 0,
          offer: { id: "out", name: "Sold tier", isSoldOut: true },
        }),
        gaGroup({
          id: "g3",
          availableCount: 3,
          offer: { id: "code", name: "Presale", accessCode: "EARLY" },
        }),
        gaGroup({ id: "g4", offer: { id: "hide", name: "Staff", isHidden: true } }),
      ],
      { includeLocked: true },
    );
    expect(tiers.map((t) => [t.name, t.state])).toEqual([
      ["General", "live"],
      ["Sold tier", "soldout"],
      ["Presale", "locked"],
    ]);
  });

  it("sellableCount uses the highest of seat ids, availableCount, and maxContiguous", () => {
    expect(sellableCount({ seatIds: ["1", "2"], availableCount: 1 } as TicketGroup)).toBe(2);
    expect(sellableCount({ maxContiguous: 4, availableCount: 2 } as TicketGroup)).toBe(4);
  });
});