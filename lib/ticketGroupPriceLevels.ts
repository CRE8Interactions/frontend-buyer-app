import type { TicketGroup } from "@/stores/filtersStore";
import { ticketGroupUnitPrice } from "@/lib/ticketGroupUnitPrice";

/** Seat counts per buyer-facing unit price (reserved seats only), for filters and map legends. */
export function priceLevelsFromTicketGroups(
  groups: Iterable<TicketGroup>,
  seatsOf: (g: TicketGroup) => number = (g) => g.availableCount ?? g.seatIds?.length ?? 1,
): { price: number; seats: number }[] {
  const by = new Map<number, number>();
  for (const g of groups) {
    if (g.GA === false && g.price != null) {
      const unit = ticketGroupUnitPrice(g);
      by.set(unit, (by.get(unit) ?? 0) + seatsOf(g));
    }
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([price, seats]) => ({ price, seats }));
}

export function priceLevelsFromSeatLookup(lookup: Record<string, TicketGroup>): { price: number; seats: number }[] {
  return priceLevelsFromTicketGroups(Object.values(lookup), (g) => g.availableCount ?? 1);
}