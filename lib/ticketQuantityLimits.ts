import { ticketGroupIsResale } from "@/lib/resaleInventory";
import type { TicketGroup } from "@/stores/filtersStore";

export type QuantityRestrictionSource = {
  minQuantity?: number | null;
  maxQuantity?: number | null;
  multipleOf?: number | null;
  incrementsOf?: number | null;
  limit?: number | null;
};

export type QuantityLimits = {
  min: number;
  max: number;
  step: number;
  valid: boolean;
};

export type RawTicketGroup = TicketGroup & {
  offer?: TicketGroup["offer"] & {
    minQuantity?: number | null;
    maxQuantity?: number | null;
    multipleOf?: number | null;
    incrementsOf?: number | null;
    limit?: number | null;
  };
};

export function sellableCount(g: RawTicketGroup) {
  const fromSeats = Array.isArray(g.seatIds) ? g.seatIds.length : 0;
  const fromAvail = Number(g.availableCount || 0);
  const fromContiguous = Number(g.maxContiguous || 0);
  return Math.max(fromSeats, fromAvail, fromContiguous);
}

function positiveInteger(value: unknown, fallback: number) {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function normalizeGlobalTicketLimit(value: unknown) {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Event admin “global ticket limit” when enabled; null when the event has no cap. */
export function eventAdminTicketLimit(event: {
  ticketLimit?: boolean;
  globalTicketLimit?: unknown;
}): number | null {
  if (!event.ticketLimit) return null;
  return normalizeGlobalTicketLimit(event.globalTicketLimit);
}

/**
 * Buy-exactly-N quantity. An explicit `limit` wins. Maximum and Multiple Of
 * set to the same number mean the same thing: the shopper can only take that
 * many, not a range of multiples up to it.
 */
function exactQuantityLimit(
  source: QuantityRestrictionSource | null | undefined,
): number | null {
  const explicit = normalizeGlobalTicketLimit(source?.limit);
  if (explicit != null) return explicit;
  const max = normalizeGlobalTicketLimit(source?.maxQuantity);
  const step = normalizeGlobalTicketLimit(
    source?.multipleOf ?? source?.incrementsOf,
  );
  if (max != null && step != null && max === step) {
    const configuredMin = positiveInteger(source?.minQuantity, 1);
    const minBelowStep =
      step > 1 &&
      configuredMin > 1 &&
      configuredMin < step &&
      configuredMin % step !== 0;
    if (!minBelowStep) return max;
  }
  return null;
}

type QuantityCapSource = QuantityRestrictionSource & {
  id?: string | number | null;
  name?: string | null;
};

type QuantityCapGroup = {
  GA?: boolean;
  generalAdmission?: boolean;
  resale?: boolean;
  on_sale_status?: string;
  offer?: QuantityCapSource | null;
  package?: QuantityCapSource | null;
  listing?: { id?: string | number | null; quantity?: number | null } | null;
  quantity?: number | null;
  availableCount?: number | null;
  /** Row inventory the seat came from. */
  seatIds?: unknown;
  /** Seat already taken out of that row by this selection. */
  seatId?: unknown;
};

function restrictionSourceFromGroup(
  group: QuantityCapGroup,
): QuantityCapSource | null {
  const source = group.package || group.offer;
  return source ?? null;
}

/** What makes two selected rows read as the same offer to the shopper. */
function selectionOfferKey(group: QuantityCapGroup) {
  const source = restrictionSourceFromGroup(group);
  const identity = source?.id ?? source?.name;
  return identity == null || identity === ""
    ? restrictionSourceKey(source)
    : String(identity);
}

function isGaGroup(group: QuantityCapGroup) {
  return Boolean(group.GA || group.generalAdmission);
}

/** Identity of the quantity rules a group carries, so mixed offers are detectable. */
function restrictionSourceKey(
  source: QuantityRestrictionSource | null | undefined,
) {
  return [
    normalizeGlobalTicketLimit(source?.limit) ?? "",
    normalizeGlobalTicketLimit(source?.minQuantity) ?? "",
    normalizeGlobalTicketLimit(source?.maxQuantity) ?? "",
    normalizeGlobalTicketLimit(source?.multipleOf ?? source?.incrementsOf) ?? "",
  ].join("|");
}

function groupMaxQuantity(group: QuantityCapGroup) {
  return (
    normalizeGlobalTicketLimit(group.offer?.limit) ??
    normalizeGlobalTicketLimit(group.offer?.maxQuantity) ??
    normalizeGlobalTicketLimit(group.package?.limit) ??
    normalizeGlobalTicketLimit(group.package?.maxQuantity)
  );
}

/** The offer/package's own per-order cap, or null when it sets none. */
export function offerMaxQuantity(group: QuantityCapGroup) {
  return groupMaxQuantity(group);
}

/** Shopper-facing name of the offer/package a group sells under. */
export function offerDisplayName(group: QuantityCapGroup) {
  const offerName = group.offer?.name;
  if (typeof offerName === "string" && offerName.trim()) return offerName.trim();
  const packageName = group.package?.name;
  return typeof packageName === "string" && packageName.trim()
    ? packageName.trim()
    : null;
}

/** Seated rows count as one ticket; GA rows count as their quantity. */
function countCartTickets(groups: QuantityCapGroup[]) {
  return groups.reduce((sum, group) => {
    if (group.GA === true || group.generalAdmission) {
      return sum + (Number(group.quantity) || 0);
    }
    if (group.GA === false) return sum + 1;
    return sum;
  }, 0);
}

/**
 * Limit that adding these tickets would break, or null when the add is allowed.
 * When every offer caps quantity, the strictest cap still bounds the whole order.
 * When one offer does not, only the offer being added is held to its own max —
 * an uncapped offer is not stopped by the other offer's ceiling.
 */
export function exceededSelectionTicketLimit(
  eventLimit: unknown,
  selected: QuantityCapGroup[],
  incoming: QuantityCapGroup[] = [],
  additionalTickets: number,
): number | null {
  const combined = [...selected, ...incoming];
  const everyOfferCaps =
    combined.length > 0 &&
    combined.every((group) => groupMaxQuantity(group) != null);

  if (everyOfferCaps || incoming.length === 0) {
    const limit = selectionTicketLimit(eventLimit, combined);
    if (!limit) return null;
    return countCartTickets(selected) + additionalTickets <= limit ? null : limit;
  }

  const incomingKeys = [...new Set(incoming.map(selectionOfferKey))];
  for (const key of incomingKeys) {
    const sample = incoming.find((group) => selectionOfferKey(group) === key);
    const cap = sample ? groupMaxQuantity(sample) : null;
    if (cap == null) continue;
    const already = countCartTickets(
      selected.filter((group) => selectionOfferKey(group) === key),
    );
    const adding =
      incomingKeys.length === 1
        ? additionalTickets
        : incoming
            .filter((group) => selectionOfferKey(group) === key)
            .reduce((sum, group) => sum + (Number(group.quantity) || 0), 0);
    if (already + adding > cap) return cap;
  }

  const eventCap = normalizeGlobalTicketLimit(eventLimit);
  const addingUncapped = incoming.some((group) => groupMaxQuantity(group) == null);
  if (eventCap == null || !addingUncapped) return null;
  return countCartTickets(selected) + additionalTickets <= eventCap
    ? null
    : eventCap;
}

/** Offer/package max when set; otherwise the event/package cap. */
export function selectionTicketLimit(
  eventLimit: unknown,
  groups: QuantityCapGroup[] = [],
) {
  const offerCaps = groups
    .map(groupMaxQuantity)
    .filter((n): n is number => n != null);
  if (offerCaps.length) return Math.min(...offerCaps);
  return normalizeGlobalTicketLimit(eventLimit);
}

function highestOfferMaxQuantity(groups: QuantityCapGroup[]) {
  if (!groups.length) return null;
  const caps = groups.map(groupMaxQuantity);
  if (caps.some((cap) => cap == null)) return null;
  return Math.max(...(caps as number[]));
}

/**
 * All / quantity list cap: highest offer maxQuantity or limit only when every
 * offer sets one; otherwise the event global limit, else `defaultMax`.
 */
export function ticketQuantityCap(
  eventLimit: unknown,
  groups: QuantityCapGroup[] = [],
  defaultMax?: number | null,
) {
  return (
    highestOfferMaxQuantity(groups) ??
    normalizeGlobalTicketLimit(eventLimit) ??
    normalizeGlobalTicketLimit(defaultMax)
  );
}

export const DEFAULT_SEATED_TICKET_LIMIT = 50;
export const DEFAULT_GA_TICKET_LIMIT = 100;

/** 1…highest offer max or limit, else 1…event limit, else 1…default. */
export function ticketQuantityOptions(
  eventLimit: unknown,
  groups: QuantityCapGroup[] = [],
  defaultMax: number = DEFAULT_SEATED_TICKET_LIMIT,
) {
  const cap = ticketQuantityCap(eventLimit, groups, defaultMax);
  if (cap == null) return [];
  return Array.from({ length: cap }, (_, i) => i + 1);
}

/** Event limit if set; otherwise the highest selected offer/package limit. */
export function selectionPaneTicketLimit(
  eventLimit: unknown,
  selected: QuantityCapGroup[],
) {
  const gaOnly =
    selected.length > 0 && selected.every(isGaGroup);
  return ticketQuantityCap(
    eventLimit,
    selected,
    gaOnly ? DEFAULT_GA_TICKET_LIMIT : DEFAULT_SEATED_TICKET_LIMIT,
  );
}

/**
 * Seats the selected offers hold in their row. Offers on one seat each cover
 * part of the row, and the seats already picked still count, so the pane states
 * the row's total rather than what one offer has left.
 */
/**
 * Highest limit the selected GA offers actually show. Two offers at 26 and 50
 * can be bought up to the larger of those, which is not the 100 GA fallback
 * and not the stricter of the two.
 */
function highestGaOfferLimit(
  selected: QuantityCapGroup[],
  eventLimit: unknown,
) {
  const byOffer = new Map<string, number>();
  selected.forEach((group) => {
    const max = limitsFromTicketGroup(
      group as QuantityCapGroup & RawTicketGroup,
      normalizeGlobalTicketLimit(eventLimit),
    ).max;
    const key = selectionOfferKey(group);
    byOffer.set(key, Math.max(byOffer.get(key) ?? 0, max));
  });
  if (byOffer.size < 2) return null;
  return Math.max(...byOffer.values());
}

function selectionRowInventory(selected: QuantityCapGroup[]) {
  if (selected.length && selected.every(isGaGroup)) {
    const byOffer = new Map<string, number>();
    selected.forEach((group) => {
      const count = sellableCount(group as RawTicketGroup);
      const key = selectionOfferKey(group);
      byOffer.set(key, Math.max(byOffer.get(key) ?? 0, count));
    });
    const total = [...byOffer.values()].reduce((sum, n) => sum + n, 0);
    return total || undefined;
  }
  const seats = new Set<string>();
  selected.forEach((group) => {
    if (Array.isArray(group.seatIds)) {
      group.seatIds.forEach((id) => seats.add(String(id)));
    }
    if (group.seatId != null) seats.add(String(group.seatId));
  });
  return seats.size || undefined;
}

/** Strictest minimum the selected offers impose. */
function selectionMinQuantity(selected: QuantityCapGroup[]) {
  const mins = selected
    .map((group) =>
      normalizeGlobalTicketLimit(restrictionSourceFromGroup(group)?.minQuantity),
    )
    .filter((min): min is number => min != null);
  return mins.length ? Math.max(...mins) : 1;
}

/**
 * Strictest maximum the selected offers impose, but only when every one of them
 * caps quantity. An uncapped offer can carry the order past the other offer's
 * ceiling, so the pane states the row's total instead of that ceiling.
 */
function selectionMaxQuantity(selected: QuantityCapGroup[]) {
  const maxes = selected.map((group) => {
    const source = restrictionSourceFromGroup(group);
    return (
      normalizeGlobalTicketLimit(source?.limit) ??
      normalizeGlobalTicketLimit(source?.maxQuantity)
    );
  });
  return maxes.length && maxes.every((max) => max != null)
    ? Math.min(...maxes)
    : null;
}

function isResaleCapGroup(group: QuantityCapGroup) {
  return (
    ticketGroupIsResale(group) ||
    (group.listing?.id != null && String(group.listing.id) !== "")
  );
}

/** One number for a resale listing. Seats from the same listing count once. */
function resaleSelectionExactLimit(selected: QuantityCapGroup[]): number | null {
  if (!selected.length || !selected.every(isResaleCapGroup)) return null;
  const quantities = new Map<string, number>();
  selected.forEach((group, index) => {
    const fromListing = Number(group.listing?.quantity);
    const quantity =
      Number.isFinite(fromListing) && fromListing > 0
        ? fromListing
        : Array.isArray(group.seatIds)
          ? group.seatIds.filter((id) => id != null && id !== "").length
          : 0;
    if (quantity <= 0) return;
    const listingId = group.listing?.id;
    const key =
      listingId != null && String(listingId) !== ""
        ? `listing:${listingId}`
        : Array.isArray(group.seatIds)
          ? `seats:${group.seatIds.map(String).sort().join(",")}`
          : `row:${group.seatId ?? index}`;
    quantities.set(key, quantity);
  });
  if (!quantities.size) return null;
  return [...quantities.values()].reduce((sum, count) => sum + count, 0);
}

/**
 * Full min/max/step copy for the map Your selection pane — mirrors GA tier notes.
 * Clamps max to `selectionPaneTicketLimit()` when that cap is tighter, and to the
 * seats the selected row holds, since that is all the map can assign. A
 * selection spanning two offers uses the strictest minimum. Two GA offers use
 * the higher of the limits they each show; seated offers use a shared maximum
 * only when every one of them caps quantity. A resale listing is one quantity,
 * so the pane states that number instead of the offer's range.
 */
export function selectionPaneRestrictionLabel(
  eventLimit: unknown,
  selected: QuantityCapGroup[] = [],
  fallbackSource?: QuantityRestrictionSource | null,
): string | null {
  const resaleLimit = resaleSelectionExactLimit(selected);
  if (resaleLimit != null) return `${resaleLimit} per order`;

  const cap = selectionPaneTicketLimit(eventLimit, selected);
  const gaOnly = selected.length > 0 && selected.every(isGaGroup);
  const defaultMax = gaOnly
    ? DEFAULT_GA_TICKET_LIMIT
    : DEFAULT_SEATED_TICKET_LIMIT;

  const mixedOffers = new Set(selected.map(selectionOfferKey)).size > 1;
  const highestGaLimit = gaOnly
    ? highestGaOfferLimit(selected, eventLimit)
    : null;
  const source = mixedOffers
    ? {
        minQuantity: selectionMinQuantity(selected),
        maxQuantity: highestGaLimit ?? selectionMaxQuantity(selected),
      }
    : selected
        .map(restrictionSourceFromGroup)
        .find((fromGroup) => fromGroup != null) ??
      fallbackSource ??
      null;

  const limits = quantityLimits(source ?? {}, {
    available: selectionRowInventory(selected),
    defaultMax,
    globalMax: normalizeGlobalTicketLimit(eventLimit),
  });

  if (!limits.valid) {
    if (cap == null) return null;
    const exactLimit = exactQuantityLimit(source);
    const capped = quantityLimits(
      exactLimit != null ? { limit: exactLimit } : { maxQuantity: cap },
      {
        available: undefined,
        defaultMax,
        globalMax: normalizeGlobalTicketLimit(eventLimit),
      },
    );
    return capped.valid ? quantityRestrictionRangeLabel(capped) : null;
  }

  const { min, step, valid } = limits;
  let { max } = limits;
  if (cap != null && max > cap) {
    max = cap;
    if (min > max) return null;
  }

  return quantityRestrictionRangeLabel({ min, max, step, valid });
}

/** Min/max ticket limit copy without step suffix (Your selection pane). */
export function quantityRestrictionRangeLabel(limits: QuantityLimits) {
  return limits.min === limits.max
    ? `${limits.min} per order`
    : `${limits.min}–${limits.max} per order`;
}

/** Normalize offer restrictions into quantities the shopper can actually buy. */
export function quantityLimits(
  source: QuantityRestrictionSource | null | undefined,
  {
    available,
    defaultMax,
    globalMax,
  }: {
    available?: number | null;
    defaultMax: number;
    globalMax?: number | null;
  },
): QuantityLimits {
  const exactLimit = exactQuantityLimit(source);
  if (exactLimit != null) {
    const inventoryMax =
      available == null
        ? exactLimit
        : Math.max(0, Math.floor(Number(available) || 0));
    const max = Math.min(exactLimit, inventoryMax);
    return { min: exactLimit, max, step: 1, valid: exactLimit <= max };
  }

  const step = positiveInteger(source?.multipleOf ?? source?.incrementsOf, 1);
  const configuredMin = positiveInteger(source?.minQuantity, 1);
  const offerMax = normalizeGlobalTicketLimit(source?.maxQuantity);
  const configuredMax = offerMax ?? defaultMax;
  const eventMax = offerMax ?? normalizeGlobalTicketLimit(globalMax) ?? configuredMax;
  const inventoryMax =
    available == null
      ? configuredMax
      : Math.max(0, Math.floor(Number(available) || 0));
  const rawMax = Math.min(configuredMax, eventMax, inventoryMax);
  const min = configuredMin;
  const max =
    step > 1 ? Math.floor(rawMax / step) * step : Math.floor(rawMax);

  return { min, max, step, valid: min <= max };
}

/** Minimum below a multiple-of step that is still a valid one-off order size. */
function belowStepMinimum(min: number, step: number) {
  return step > 1 && min > 1 && min < step && min % step !== 0;
}

/** Every purchasable quantity for these limits up to `hi` (defaults to `limits.max`). */
export function quantitiesForLimits(limits: QuantityLimits, hi?: number) {
  if (!limits.valid) return [];
  const cap = Math.min(limits.max, hi ?? limits.max);
  const out: number[] = [];
  if (limits.step === 1) {
    for (let q = limits.min; q <= cap; q++) out.push(q);
    return out;
  }
  if (belowStepMinimum(limits.min, limits.step)) out.push(limits.min);
  for (let q = Math.max(limits.step, limits.min); q <= cap; q += limits.step) {
    if (!out.includes(q)) out.push(q);
  }
  return out;
}

export function quantityIsAllowed(quantity: number, limits: QuantityLimits) {
  if (!limits.valid || quantity < limits.min || quantity > limits.max) {
    return false;
  }
  if (limits.step === 1) return true;
  if (quantity % limits.step === 0 && quantity >= limits.step) return true;
  return belowStepMinimum(limits.min, limits.step) && quantity === limits.min;
}

/**
 * Inventory cap for a listing's quantity range. Seated rows use every seat
 * still in the group, the way legacy quickpicks use `seatIds.length`, so a
 * gap in the row does not shrink "1–6" down to the longest contiguous run.
 */
export function inventoryCapForLimits(group: RawTicketGroup) {
  if (isGaGroup(group)) return sellableCount(group);
  if (Array.isArray(group.seatIds) && group.seatIds.length > 0) {
    return group.seatIds.length;
  }
  return Math.max(
    Number(group.availableCount || 0),
    Number(group.maxContiguous || 0),
  );
}

/** Single source of truth for offer/package limits across listings, GA, and map. */
export function limitsFromTicketGroup(
  group: QuantityCapGroup & RawTicketGroup,
  globalMax?: number | null,
): QuantityLimits {
  const listingQuantity = Number(group.listing?.quantity);
  if (
    !isGaGroup(group) &&
    Number.isFinite(listingQuantity) &&
    listingQuantity > 0
  ) {
    return { min: listingQuantity, max: listingQuantity, step: 1, valid: true };
  }
  const source = restrictionSourceFromGroup(group);
  const ga = isGaGroup(group);
  return quantityLimits(source, {
    available: inventoryCapForLimits(group),
    defaultMax: ga ? DEFAULT_GA_TICKET_LIMIT : DEFAULT_SEATED_TICKET_LIMIT,
    globalMax,
  });
}

/** Seated offers remain visible on the map even when they require a group. */
export function offerAllowedOnSeatedMap(
  source?: QuantityRestrictionSource | null,
) {
  void source;
  return true;
}

/**
 * Ordinary seated offers pick the clicked seat only. Group-restricted offers
 * (BOGO, pairs, exact quantities) use the row inventory so the map can assign
 * the clicked seat and the remaining required seats together.
 */
export function limitsFromSeatedOfferRow(
  group?: QuantityCapGroup & RawTicketGroup,
  globalMax?: number | null,
): QuantityLimits {
  if (!group) return { min: 1, max: 1, step: 1, valid: true };
  const rowAvailable = Array.isArray(group.seatIds)
    ? group.seatIds.length
    : sellableCount(group);
  const limits = limitsFromTicketGroup(
    {
      ...group,
      availableCount: rowAvailable,
      maxContiguous: rowAvailable,
    },
    globalMax,
  );
  // A group offer sells as one block, so the stepper jumps straight to the
  // required quantity on the first click and has nowhere else to go.
  if (limits.min > 1 || limits.step > 1) {
    return { min: limits.min, max: limits.min, step: 1, valid: limits.valid };
  }
  return { min: 1, max: 1, step: 1, valid: true };
}

/** Whether a seated map tooltip should list this offer row. */
export function shouldShowSeatedMapOfferRow(
  group?: QuantityCapGroup & RawTicketGroup,
  globalMax?: number | null,
): boolean {
  void group;
  void globalMax;
  return true;
}

/** Offers on a seat that shoppers can pick from the seated map. */
export function seatedMapSelectableOffers(
  groups: RawTicketGroup[],
  globalMax?: number | null,
) {
  return groups.filter((group) => shouldShowSeatedMapOfferRow(group, globalMax));
}

export function hasSeatedMapSelectableOffers(
  groups: RawTicketGroup[],
  globalMax?: number | null,
) {
  return seatedMapSelectableOffers(groups, globalMax).length > 0;
}

/**
 * Seated map offer row copy. Ordinary offers sell the clicked seat and say
 * nothing; group-restricted ones name the minimum or exact quantity, not a range.
 */
export function seatedOfferRowRestrictionLabel(
  source: QuantityRestrictionSource | null | undefined,
  limits?: QuantityLimits,
): string | null {
  void limits;
  const exactLimit = exactQuantityLimit(source);
  if (exactLimit != null && exactLimit > 1) return `Exact of ${exactLimit}`;
  const configuredMin = positiveInteger(source?.minQuantity, 1);
  return configuredMin > 1 ? `Minimum of ${configuredMin}` : null;
}

export function limitsFromListing(
  listing: {
    min: number;
    max: number;
    multipleOf?: number;
    cartGroup?: Record<string, unknown>;
  },
  globalMax?: number | null,
): QuantityLimits {
  const group = listing.cartGroup as RawTicketGroup | undefined;
  if (group && (group.offer || group.package)) {
    return limitsFromTicketGroup(group, globalMax);
  }
  return {
    min: listing.min,
    max: listing.max,
    step: Math.max(1, listing.multipleOf || 1),
    valid: listing.min <= listing.max,
  };
}

export function limitsFromGaTier(
  tier: {
    min?: number;
    max?: number;
    multipleOf?: number;
    /** Tier inventory (summed GA groups), not only the lead group's row. */
    available?: number;
    cartGroup?: Record<string, unknown>;
  },
  globalMax?: number | null,
): QuantityLimits {
  const group = tier.cartGroup as RawTicketGroup | undefined;
  const source = (group?.offer || group?.package) as
    | QuantityRestrictionSource
    | undefined;
  const tierSource: QuantityRestrictionSource = {
    ...(source || {}),
    minQuantity: tier.min ?? source?.minQuantity,
    maxQuantity: tier.max ?? source?.maxQuantity,
    multipleOf: tier.multipleOf ?? source?.multipleOf ?? source?.incrementsOf,
    limit: source?.limit,
  };
  const inventoryAvailable =
    tier.available != null
      ? Math.max(0, Math.floor(Number(tier.available) || 0))
      : group
        ? inventoryCapForLimits(group)
        : undefined;
  return quantityLimits(tierSource, {
    available: inventoryAvailable,
    defaultMax: DEFAULT_GA_TICKET_LIMIT,
    globalMax,
  });
}

/** Default quantity filter when listings load. */
export function initialTicketQuantity(
  listings: Array<{
    min: number;
    max: number;
    multipleOf?: number;
    cartGroup?: Record<string, unknown>;
  }>,
  globalMax?: number | null,
) {
  if (
    listings.some((listing) =>
      quantityIsAllowed(2, limitsFromListing(listing, globalMax)),
    )
  ) {
    return 2;
  }
  const minimums = listings
    .map((listing) => limitsFromListing(listing, globalMax))
    .filter((limits) => limits.valid)
    .map((limits) => limits.min);
  return minimums.length ? Math.min(...minimums) : 1;
}

/** Valid picker values for an offer — mirrors blocktickets getValidQuantitiesForTicketGroup. */
export function validQuantityOptions(
  source: QuantityRestrictionSource | null | undefined,
  {
    available,
    defaultMax,
    globalMax,
  }: {
    available?: number;
    defaultMax: number;
    globalMax?: number | null;
  },
) {
  const limits = quantityLimits(source, { available, defaultMax, globalMax });
  return quantitiesForLimits(limits);
}

/**
 * Party-size chips when one or more ticket types are picked: min, max, and
 * multiple-of from those offers only (not 1…event max with most rows blocked).
 */
export function partyQuantityChoices(
  eventLimit: unknown,
  groups: QuantityCapGroup[],
  maxSeats: number,
): number[] {
  if (!groups.length) return [];
  const globalMax = normalizeGlobalTicketLimit(eventLimit);
  const offerKeys = new Set(groups.map(selectionOfferKey));
  const source =
    offerKeys.size === 1
      ? (restrictionSourceFromGroup(groups[0] as RawTicketGroup) ?? null)
      : ({
          minQuantity: selectionMinQuantity(groups),
          maxQuantity: selectionMaxQuantity(groups),
        } as QuantityRestrictionSource);
  const cap = ticketQuantityCap(eventLimit, groups, maxSeats) ?? maxSeats;
  const limits = quantityLimits(source ?? {}, {
    available: undefined,
    defaultMax: maxSeats,
    globalMax,
  });
  if (!limits.valid) return [];
  const hi = Math.min(limits.max, cap, maxSeats);
  return quantitiesForLimits(limits, hi);
}

/** Keep a quantity inside the range and on a valid multiple. */
export function clampQuantity(quantity: number, limits: QuantityLimits) {
  if (!limits.valid) return 0;
  const options = quantitiesForLimits(limits);
  if (!options.length) return 0;
  if (quantity <= options[0]) return options[0];
  const last = options[options.length - 1];
  if (quantity >= last) return last;
  let best = options[0];
  for (const q of options) {
    if (Math.abs(q - quantity) < Math.abs(best - quantity)) best = q;
  }
  return best;
}

function quantityStepSuffix(step: number) {
  return step > 1 ? ` · Increments of ${step}` : "";
}

export function quantityRestrictionLabel(limits: QuantityLimits) {
  const range = quantityRestrictionRangeLabel(limits);
  return `${range}${quantityStepSuffix(limits.step)}`;
}

/**
 * Limits an offer row shows. Configured exact limits stay visible even when
 * inventory makes the offer temporarily unpurchasable.
 */
export function offerRestrictionLimits(
  source: QuantityRestrictionSource | null | undefined,
  limits: QuantityLimits,
): QuantityLimits | null {
  const exactLimit = exactQuantityLimit(source);
  if (exactLimit != null) {
    return { min: exactLimit, max: exactLimit, step: 1, valid: true };
  }

  const offerMax = normalizeGlobalTicketLimit(source?.maxQuantity);
  const offerMin = positiveInteger(source?.minQuantity, 1);
  if (offerMax != null && offerMin === offerMax) {
    const step = positiveInteger(
      source?.multipleOf ?? source?.incrementsOf,
      1,
    );
    return { min: offerMax, max: offerMax, step, valid: true };
  }

  if (!limits.valid) return null;
  return limits;
}

/**
 * Unconstrained GA default: 1–100, no increment. Shown once in the popover
 * header instead of on every offer row.
 */
export function isUnconstrainedGaTicketLimit(
  limits: QuantityLimits | null | undefined,
) {
  return Boolean(
    limits &&
      limits.min === 1 &&
      limits.max === DEFAULT_GA_TICKET_LIMIT &&
      limits.step === 1,
  );
}

/**
 * GA popover offer-row copy. Hide the unconstrained default (1–100).
 */
export function gaOfferRowRestrictionLabel(
  source: QuantityRestrictionSource | null | undefined,
  limits: QuantityLimits,
): string | null {
  const display = offerRestrictionLimits(source, limits);
  if (!display || isUnconstrainedGaTicketLimit(display)) return null;
  return quantityRestrictionLabel(display);
}

/** Header copy when at least one GA offer still uses the 1–100 default. */
export function gaPopoverDefaultLimitLabel(
  rows: Array<QuantityLimits | null>,
): string | null {
  if (!rows.some((row) => isUnconstrainedGaTicketLimit(row))) return null;
  return quantityRestrictionLabel({
    min: 1,
    max: DEFAULT_GA_TICKET_LIMIT,
    step: 1,
    valid: true,
  });
}

/**
 * One shopper-facing limit line for the offers a popover lists: the shared copy
 * when the offers agree, otherwise the full span they allow together.
 */
export function offerListRestrictionLabel(
  rows: Array<QuantityLimits | null>,
): string | null {
  const shown = rows.filter((row): row is QuantityLimits => row != null);
  if (!shown.length) return null;
  const steps = new Set(shown.map((row) => row.step));
  return quantityRestrictionLabel({
    min: Math.min(...shown.map((row) => row.min)),
    max: Math.max(...shown.map((row) => row.max)),
    step: steps.size === 1 ? shown[0].step : 1,
    valid: true,
  });
}

/** Listing row copy: `2 – 20 Tickets`. */
export function listingAvailabilityRange(
  min: number,
  max: number,
) {
  if (min === max) {
    return min === 1 ? "1 Ticket" : `${min} Tickets`;
  }
  return `${min} – ${max} Tickets`;
}

/** Stable offer identity for per-seat picks and quantity rules. */
export function offerSelectionKey(group: QuantityCapGroup) {
  return selectionOfferKey(group);
}

/** Seats in the map selection sold under one offer (optional seat excluded). */
export function countSeatedTicketsOnOffer(
  selected: QuantityCapGroup[],
  offerKey: string,
  excludeSeatId?: string | number | null,
) {
  return selected.filter((group) => {
    if (group.GA === true) return false;
    if (
      excludeSeatId != null &&
      String(group.seatId) === String(excludeSeatId)
    ) {
      return false;
    }
    return selectionOfferKey(group) === offerKey;
  }).length;
}

/** Offer rules for how many seats in the cart may use one offer (not per-seat inventory). */
export function seatedOfferOrderLimits(
  group: QuantityCapGroup & RawTicketGroup,
  eventLimit?: number | null,
): QuantityLimits {
  const source = restrictionSourceFromGroup(group);
  const base = quantityLimits(source, {
    defaultMax: DEFAULT_SEATED_TICKET_LIMIT,
    globalMax: eventLimit,
  });
  return offerRestrictionLimits(source, base) ?? base;
}

function offerHasConfiguredQuantityRules(
  source: QuantityRestrictionSource | null | undefined,
) {
  if (!source) return false;
  if (exactQuantityLimit(source) != null) return true;
  if (positiveInteger(source.minQuantity, 1) > 1) return true;
  if (normalizeGlobalTicketLimit(source.maxQuantity) != null) return true;
  if (
    normalizeGlobalTicketLimit(source.multipleOf ?? source.incrementsOf) !=
    null
  ) {
    return true;
  }
  return false;
}

/**
 * Limit line under a seat or GA stepper: offer rules first, then stepper limits
 * when they are tighter than open inventory (GA may hide the generic 1–100 default).
 */
export function offerDetailRestrictionLabel(
  group: QuantityCapGroup & RawTicketGroup,
  limits: QuantityLimits,
  openInventory: number,
  eventLimit?: number | null,
  opts?: { hideUnconstrainedGaDefault?: boolean },
): string | null {
  const source = restrictionSourceFromGroup(group);
  if (offerHasConfiguredQuantityRules(source)) {
    const exact = exactQuantityLimit(source);
    if (exact != null && exact > 1) {
      return seatedOfferRowRestrictionLabel(source);
    }
    const orderLimits = seatedOfferOrderLimits(group, eventLimit);
    const uncapped = offerRestrictionLimits(source, orderLimits) ?? orderLimits;
    const capped: QuantityLimits = {
      min: Math.max(uncapped.min, limits.min),
      max: Math.min(uncapped.max, limits.max),
      step: uncapped.step,
      valid:
        limits.valid &&
        uncapped.valid &&
        Math.max(uncapped.min, limits.min) <=
          Math.min(uncapped.max, limits.max),
    };
    if (capped.valid) return quantityRestrictionLabel(capped);
    if (uncapped.valid) return quantityRestrictionLabel(uncapped);
    return null;
  }
  if (!limits.valid) return null;
  if (
    opts?.hideUnconstrainedGaDefault &&
    isUnconstrainedGaTicketLimit(limits)
  ) {
    return null;
  }
  if (
    limits.min > 1 ||
    limits.step > 1 ||
    limits.max < openInventory
  ) {
    return quantityRestrictionLabel(limits);
  }
  return null;
}

/** Per-seat offer picker: limit line only when the offer sets rules (not the event default cap). */
export function seatedOfferOrderRestrictionLabel(
  group: QuantityCapGroup & RawTicketGroup,
  eventLimit?: number | null,
): string | null {
  const source = restrictionSourceFromGroup(group);
  if (!offerHasConfiguredQuantityRules(source)) return null;
  const limits = seatedOfferOrderLimits(group, eventLimit);
  const display = offerRestrictionLimits(source, limits) ?? limits;
  const exact = exactQuantityLimit(source);
  if (exact != null && exact > 1) {
    return seatedOfferRowRestrictionLabel(source);
  }
  return quantityRestrictionLabel(display);
}

export function seatedOfferQuantityAllowed(
  offerTicketCount: number,
  group: QuantityCapGroup & RawTicketGroup,
  eventLimit?: number | null,
) {
  const limits = seatedOfferOrderLimits(group, eventLimit);
  return limits.valid && quantityIsAllowed(offerTicketCount, limits);
}

function countSeatedNotOnOffer(
  selected: QuantityCapGroup[],
  offerKey: string,
  excludeSeatId?: string | number | null,
) {
  return selected.filter((group) => {
    if (group.GA === true) return false;
    if (
      excludeSeatId != null &&
      String(group.seatId) === String(excludeSeatId)
    ) {
      return false;
    }
    return selectionOfferKey(group) !== offerKey;
  }).length;
}

/** True when some ticket count between `from` and `from + room` satisfies `limits`. */
function canReachValidOfferCount(
  from: number,
  room: number,
  limits: QuantityLimits,
) {
  if (!limits.valid || from > limits.max) return false;
  const maxPossible = from + room;
  if (maxPossible < limits.min) return false;
  for (let n = from; n <= Math.min(maxPossible, limits.max); n++) {
    if (quantityIsAllowed(n, limits)) return true;
  }
  return false;
}

/**
 * After putting `seatId` on an offer, can the pick still end up with a valid
 * order-wide count on that offer (other seats may leave or join that offer).
 */
function canReachValidOfferCountForSeatSwitch(
  selected: QuantityCapGroup[],
  seatId: string | number,
  offerKey: string,
  limits: QuantityLimits,
) {
  if (!limits.valid) return false;
  const seated = selected.filter((g) => g.GA !== true);
  const seatOnOffer = seated.some(
    (g) =>
      String(g.seatId) === String(seatId) &&
      selectionOfferKey(g) === offerKey,
  );
  const countOnOffer = countSeatedTicketsOnOffer(selected, offerKey);
  if (seatOnOffer) {
    return quantityIsAllowed(countOnOffer, limits);
  }
  if (countOnOffer >= limits.max) return false;
  const countAfter = countOnOffer + 1;
  if (limits.min === limits.max && countAfter > limits.max) return false;
  const otherOnSameOffer = countSeatedTicketsOnOffer(
    selected,
    offerKey,
    seatId,
  );
  const roomOffOtherOffers = countSeatedNotOnOffer(selected, offerKey, seatId);
  const minN = Math.max(0, countAfter - otherOnSameOffer);
  const maxN = Math.min(limits.max, countAfter + roomOffOtherOffers);
  for (let n = minN; n <= maxN; n++) {
    if (quantityIsAllowed(n, limits)) return true;
  }
  return false;
}

/** Subline when a per-seat offer dropdown option is disabled. */
export function seatedOfferDropdownDisabledHint(
  selected: QuantityCapGroup[],
  seatId: string | number,
  group: QuantityCapGroup & RawTicketGroup,
  eventLimit?: number | null,
): string {
  const source = restrictionSourceFromGroup(group);
  if (offerHasConfiguredQuantityRules(source)) {
    const key = selectionOfferKey(group);
    const limits = seatedOfferOrderLimits(group, eventLimit);
    const count = countSeatedTicketsOnOffer(selected, key);
    if (count >= limits.max) return "Limit already reached";
    return "";
  }
  return "";
}

/**
 * Whether `seatId` may use `group`: reachable aggregate for that offer and the
 * whole seated pick stays valid after the assignment.
 */
export function seatedOfferSwitchAllowed(
  selected: QuantityCapGroup[],
  seatId: string | number,
  group: QuantityCapGroup & RawTicketGroup,
  eventLimit?: number | null,
) {
  const limits = seatedOfferOrderLimits(group, eventLimit);
  if (!limits.valid) return false;
  const key = selectionOfferKey(group);
  if (
    !canReachValidOfferCountForSeatSwitch(selected, seatId, key, limits)
  ) {
    return false;
  }
  return true;
}

export function seatedOfferSelectionStatus(
  selected: QuantityCapGroup[],
  group: QuantityCapGroup & RawTicketGroup,
  eventLimit?: number | null,
) {
  const key = selectionOfferKey(group);
  const count = countSeatedTicketsOnOffer(selected, key);
  const limits = seatedOfferOrderLimits(group, eventLimit);
  const allowed =
    limits.valid && quantityIsAllowed(count, limits);
  return { allowed, count, limits, offerKey: key };
}

/** Per-seat row note when the offer's ticket count in the order is wrong. */
export function seatedOfferSelectionNote(
  limits: QuantityLimits,
  count: number,
): string | null {
  if (!limits.valid || quantityIsAllowed(count, limits)) return null;
  if (limits.min === limits.max) {
    const n = limits.min;
    return `This offer needs exactly ${n} ${n === 1 ? "ticket" : "tickets"} in your order (${count} now)`;
  }
  return `${quantityRestrictionLabel(limits)} · ${count} on this offer now`;
}

export function selectedSeatedPerOfferValid(
  selected: QuantityCapGroup[],
  eventLimit?: number | null,
) {
  return seatedPerOfferCheckoutRestriction(selected, eventLimit) == null;
}

export type SeatedPerOfferCheckoutRestriction = {
  offerName: string;
  restrictionLabel: string;
};

/** Restriction copy for checkout when any offer's seat count in the order is invalid. */
export function seatedPerOfferCheckoutRestriction(
  selected: QuantityCapGroup[],
  eventLimit?: number | null,
): SeatedPerOfferCheckoutRestriction | null {
  const seated = selected.filter((g) => g.GA !== true);
  const keys = [...new Set(seated.map(selectionOfferKey))];
  for (const key of keys) {
    const sample = seated.find((g) => selectionOfferKey(g) === key);
    if (!sample) continue;
    const count = countSeatedTicketsOnOffer(seated, key);
    const group = sample as QuantityCapGroup & RawTicketGroup;
    if (!seatedOfferQuantityAllowed(count, group, eventLimit)) {
      const limits = seatedOfferOrderLimits(group, eventLimit);
      return {
        offerName: offerDisplayName(group) ?? "This offer",
        restrictionLabel: quantityRestrictionLabel(limits),
      };
    }
  }
  return null;
}
