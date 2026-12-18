import { getTicketGroups } from "@/lib/api";
import type { AxiosResponse } from "axios";
import {
  accessCodesFromTokens,
  ticketingFiltersFetchKey,
  type TicketingFilters,
  type TicketingSort,
} from "@/lib/ticketingQuery";

export const BASELINE_INVENTORY_FILTERS: TicketingFilters = {
  quantity: 0,
  accessible: false,
  sort: "price",
  offerIds: [],
  accessCodes: [],
  accessCodeTokens: [],
};

function eventInventoryId(event: unknown) {
  const ev = event as { uuid?: string; id?: string | number } | null | undefined;
  return String(ev?.uuid ?? ev?.id ?? "");
}

/** Stable key for one inventory snapshot (quantity/offer chips are applied client-side). */
export function ticketGroupInventoryKey(
  event: unknown,
  filters: TicketingFilters,
) {
  const tokens = filters.accessCodeTokens ?? [];
  return `${eventInventoryId(event)}|${ticketingFiltersFetchKey(
    {
      quantity: 0,
      accessible: filters.accessible,
      sort: filters.sort,
      offerIds: [],
      accessCodes: filters.accessCodes ?? [],
    },
    tokens,
  )}`;
}

/** Last successful client fetch — skips duplicate refresh/unlock refetches. */
export let lastTicketGroupInventoryKey: string | null = null;

/** Record inventory already loaded (e.g. HTML prefetch) so refresh does not POST again. */
export function markTicketGroupInventoryLoaded(
  event: unknown,
  filters: TicketingFilters,
) {
  lastTicketGroupInventoryKey = ticketGroupInventoryKey(event, filters);
}

const ticketGroupsInflight = new Map<string, Promise<AxiosResponse>>();

export function fetchTicketGroupInventory(
  event: unknown,
  filters: TicketingFilters,
) {
  const tokens = filters.accessCodeTokens ?? [];
  const key = ticketGroupInventoryKey(event, filters);
  const existing = ticketGroupsInflight.get(key);
  if (existing) return existing;

  const request = getTicketGroups({
    event,
    quantity: filters.quantity,
    offerIds: filters.offerIds ?? [],
    priceRange: [0, 500],
    accessCodes:
      tokens.length > 0
        ? accessCodesFromTokens(tokens)
        : filters.accessCodes ?? [],
    accessible: filters.accessible,
    sort: filters.sort as TicketingSort,
    returnLocked: true,
  })
    .then((response) => {
      lastTicketGroupInventoryKey = key;
      return response;
    })
    .finally(() => {
      ticketGroupsInflight.delete(key);
    });

  ticketGroupsInflight.set(key, request);
  return request;
}