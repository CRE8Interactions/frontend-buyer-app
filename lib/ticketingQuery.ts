export type TicketingSort = "price" | "bestseat";

export type TicketingFilters = {
  quantity: number;
  accessible: boolean;
  sort: TicketingSort;
  offerIds: Array<string | number>;
  accessCodes: string[];
  accessCodeTokens?: string[];
  defaultQuantity?: number;
};

/** Cheapest first — what the listings show before the shopper changes the sort. */
const DEFAULT_SORT: TicketingSort = "price";

export function parseTicketingSearchParams(search: URLSearchParams): {
  quantity?: number;
  sort?: TicketingFilters["sort"];
  accessible?: boolean;
  offerIds: Array<string | number>;
  accessCodeTokens: string[];
} {
  const quantityRaw = search.get("quantity");
  const quantity = Number(quantityRaw);
  const sortRaw = search.get("sort");
  // Only the legacy values are honoured; anything else falls back to the default.
  const sort: TicketingSort | undefined =
    sortRaw === "price" || sortRaw === "bestseat" ? sortRaw : undefined;
  const offers = search.get("offers");
  const access = search.get("access_code");

  return {
    ...(Number.isFinite(quantity) && quantity > 0 ? { quantity } : {}),
    ...(sort ? { sort } : {}),
    ...(search.get("accessible") === "true" ? { accessible: true } : {}),
    offerIds: offers
      ? offers
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      : [],
    accessCodeTokens: access
      ? access
          .split(",")
          .map((token) => token.trim())
          .filter(Boolean)
      : [],
  };
}

/** Codes sent to getTicketGroups — the value after `offerId:`. */
export function accessCodesFromTokens(tokens: string[]): string[] {
  return tokens
    .map((token) => {
      const split = token.indexOf(":");
      return split >= 0 ? token.slice(split + 1).trim() : token.trim();
    })
    .filter(Boolean);
}

export function offerIdFromAccessToken(token: string): string {
  const split = token.indexOf(":");
  return split >= 0 ? token.slice(0, split).trim() : "";
}

/** Access-code tokens written to `?access_code=` after unlock and deep-link bootstrap. */
export function listingAccessCodeTokensForUrl(
  liveTokens: string[],
  options: { preserveUrl: boolean; bootTokens: string[] },
): string[] {
  if (liveTokens.length > 0) return liveTokens;
  if (options.preserveUrl) return options.bootTokens;
  return [];
}

/** Offer ids written to `?offers=` from chip selection and deep-link bootstrap. */
export function listingOfferIdsForUrl(
  selectedOfferNames: string[],
  resolvedOfferIds: Array<string | number>,
  options: { preserveUrl: boolean; bootOfferIds: Array<string | number> },
): Array<string | number> {
  if (selectedOfferNames.length > 0) return resolvedOfferIds;
  if (options.preserveUrl) return options.bootOfferIds;
  return [];
}

export function listingFiltersFromSearch(search: URLSearchParams): TicketingFilters {
  const parsed = parseTicketingSearchParams(search);
  return {
    quantity: parsed.quantity ?? 0,
    accessible: Boolean(parsed.accessible),
    sort: parsed.sort ?? DEFAULT_SORT,
    offerIds: parsed.offerIds,
    accessCodes: accessCodesFromTokens(parsed.accessCodeTokens),
  };
}

export type ListingUiSort = "match" | "low" | "high" | "close";

export function listingSortFromTicketingUrl(
  sort: TicketingSort | undefined,
): ListingUiSort {
  if (sort === "bestseat") return "match";
  if (sort === "price") return "low";
  return "match";
}

export function ticketingSortFromListingUi(sort: ListingUiSort): TicketingSort {
  return sort === "match" || sort === "close" ? "bestseat" : "price";
}

export function hasListingQueryFilters(search: URLSearchParams) {
  const parsed = parseTicketingSearchParams(search);
  return Boolean(
    parsed.quantity ||
      parsed.sort ||
      parsed.accessible ||
      parsed.offerIds.length ||
      parsed.accessCodeTokens.length,
  );
}

export function ticketingSearchFromFilters(
  filters: TicketingFilters,
  accessCodeTokens: string[] = [],
): URLSearchParams {
  const next = new URLSearchParams();

  // Only choices the shopper made belong here: an unlocked offer link should
  // read as that offer, not carry the quantity and sort the page started on.
  if (filters.quantity > 0 && filters.quantity !== filters.defaultQuantity) {
    next.set("quantity", String(filters.quantity));
  }
  if (filters.sort && filters.sort !== DEFAULT_SORT) {
    next.set("sort", filters.sort);
  }
  if (filters.accessible) next.set("accessible", "true");
  if (filters.offerIds?.length) {
    next.set("offers", filters.offerIds.map(String).join(","));
  }
  if (accessCodeTokens.length) {
    next.set("access_code", accessCodeTokens.join(","));
  }
  return next;
}

export function ticketingSearchHref(
  pathname: string,
  filters: TicketingFilters,
  accessCodeTokens: string[] = [],
) {
  const params = ticketingSearchFromFilters(filters, accessCodeTokens).toString();
  return params ? `${pathname}?${params}` : pathname;
}

/** Stable key for inventory refetch — skip duplicate get-ticket-groups when unchanged. */
export function ticketingFiltersFetchKey(
  filters: TicketingFilters,
  accessCodeTokens: string[] = [],
) {
  return JSON.stringify({
    quantity: filters.quantity,
    accessible: filters.accessible,
    sort: filters.sort,
    offerIds: [...(filters.offerIds ?? [])].map(String).sort(),
    accessCodeTokens: [...accessCodeTokens].sort(),
  });
}

/** True when `currentSearch` already reflects `filters` (ignores param order). */
export function listingSearchMatchesFilters(
  filters: TicketingFilters,
  accessCodeTokens: string[],
  currentSearch: URLSearchParams,
) {
  const built = ticketingSearchFromFilters(filters, accessCodeTokens);
  const keys = new Set([...built.keys(), ...currentSearch.keys()]);
  for (const key of keys) {
    if (built.get(key) !== currentSearch.get(key)) return false;
  }
  return true;
}
