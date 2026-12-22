import type { TicketGroup } from "@/stores/filtersStore";

/** Buyer-facing unit price: free offers are $0 even when the API still carries a nominal offerPrice on the group. */
export function ticketGroupUnitPrice(ticketGroup: TicketGroup): number {
  const offer =
    ticketGroup?.offer ||
    ticketGroup?.package ||
    (ticketGroup?.listing as { offer?: { freeOffer?: boolean } } | undefined)
      ?.offer;
  if (
    offer &&
    typeof offer === "object" &&
    "freeOffer" in offer &&
    (offer as { freeOffer?: boolean }).freeOffer
  ) {
    return 0;
  }
  if (ticketGroup.free === true) return 0;
  const raw = Number(ticketGroup.price);
  return Number.isFinite(raw) ? raw : 0;
}