"use client";

import { snapOf } from "@/lib/demo/href";
import { secName } from "@/lib/secName";
import { useCallback, useEffect, useMemo, useState } from "react";
import { takeSeasonPrefetch } from "./seasonPrefetch";
import {
  findOffersByAccessCode,
  getEventByShortCode,
  getResaleTickets,
  getSeatmapByShortCode,
} from "@/lib/api";
import {
  BASELINE_INVENTORY_FILTERS,
  fetchTicketGroupInventory,
  markTicketGroupInventoryLoaded,
  ticketGroupInventoryKey,
  lastTicketGroupInventoryKey,
} from "@/lib/inventoryFetch";
import { priceLevelsFromSeatLookup, priceLevelsFromTicketGroups } from "@/lib/ticketGroupPriceLevels";
import { listingStillNeedsAccessCode } from "@/lib/offerAccessListing";
import {
  accessCodeEntry,
  mergeAccessCodeEntries,
} from "@/lib/offerCodeAccess";
import {
  finalizeUnlockedInventory,
  unlockOfferInTicketGroups,
  verifyOfferAccessCode,
} from "@/lib/offerUnlock";
import { isConnectedCatalogOffer, isOfferHidden, parseTicketGroupInventory } from "@/lib/offerCatalog";
import { omitHiddenSectionGroups } from "@/lib/hiddenSections";
import { withResaleInventory } from "@/lib/resaleInventory";
import {
  offerIdFromAccessToken,
  parseTicketingSearchParams,
  type TicketingFilters,
} from "@/lib/ticketingQuery";
import { createSeatLookupTables, createSectionLookupTable, type SeatmapBackground, type SeatmapMapping } from "@/lib/seatmapLookups";
import {
  clampQuantity,
  DEFAULT_GA_TICKET_LIMIT,
  DEFAULT_SEATED_TICKET_LIMIT,
  eventAdminTicketLimit,
  limitsFromGaTier,
  limitsFromTicketGroup,
  partyQuantityChoices,
  quantityIsAllowed,
  offerDetailRestrictionLabel,
  quantityRestrictionRangeLabel,
  normalizeGlobalTicketLimit,
  type QuantityLimits,
} from "@/lib/ticketQuantityLimits";
import { ticketGroupUnitPrice } from "@/lib/ticketGroupUnitPrice";
import useFiltersStore, { type TicketGroup } from "@/stores/filtersStore";
import useSeatmapStore from "@/stores/seatmapStore";

/* OUR COPY of app/[slug]/SeasonSeatmap.tsx (map-studio/ui). It has its own seat tables, so the studio scene and this file must be used together.
   The data behind the season seats page: the real seatmap, ticket groups and prices for the team's seated home game, the same ones the event pages use,
   loaded into the shared seatmap store that InteractiveSeatmap reads. The picked seats live in that store, so the page beside the map reads the same seats.
   A season seat carries over to every home game, so the page prices a seat as this game's price times the number of games. */

export type SeasonEventRef = { slug: string; code: string };

/** an offer's name as the buyer reads it: names typed in capitals ("HUMANE SOCIETY FUNDRAISER") are shown in title case, the way every other name is; short ones (VIP, GA) stay */
/** names of the event's default offer (isDefaultOffer, live data calls it "Standard Admission"), filled when the inventory loads: the buyer reads it as "Standard".
   It is a ticket type, not a way in: reserved and general-admission tickets can both be sold as it (2026-11-29). */
const defaultOffers = new Set<string>();
export const offerTitle = (s: string) => defaultOffers.has(s.trim()) ? "Standard" : (s.length > 4 && s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase().replace(/(^|[\s\-/(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()) : s);

/** "Sec FF · Row 4 · Seat 12" for a seat picked on the map */
export const seatLabel = (g: TicketGroup) =>
  g.GA ? `${g.sectionName ? secName(String(g.sectionName)) : "General admission"}${g.quantity ? ` × ${g.quantity}` : ""}` : `${secName(String(g.sectionName || g.sectionNumber))} · Row ${g.rowName || g.rowNumber} · Seat ${g.seatNumber}`;

type Loaded = { key: string; map: Record<string, unknown>; groups: TicketGroup[]; event: Record<string, unknown> };
let cache: Loaded | null = null;
/** the ticketing API's seat map for the event on the page, once it has arrived (sections, rows and seats as the API has them, and the file of its artwork) */
export const apiSeatmap = () => cache?.map ?? null;
/* the ticket limit the seats were last installed with, and the codes entered so far, so a code can open more seats and put the tables back up the same way */
let lastMax = 8;
let accessCodeTokens: string[] = [];
let baselineGroups: TicketGroup[] = [];
/** listing rows may use a quantity-filtered snapshot while the map keeps baseline seats */
let listingLookup: Record<string, TicketGroup> | null = null;
/* the offer the buyer picked (its id): a seat sold as several offers is shown as that one, at its price */
let pickedOffers: (string | number)[] = [];
/* the map's seat tables and section fills as the API gave them, so a filter can narrow what the map shows and a cleared filter can put it all back */
let base: { lookup: Record<string, TicketGroup>; offers: Record<string, TicketGroup[]>; sections: NonNullable<SeatmapMapping["sections"]> } | null = null;
/* what the map already uses for a seat nobody can buy, so a seat that does not fit the filter looks the same as a taken one */
const UNAVAILABLE = "#E6E8EC";

const toBackground = (raw: unknown): SeatmapBackground | null => {
  if (!raw) return null;
  if (typeof raw === "string") return { url: raw, width: 1000, height: 1000 };
  const o = raw as { url?: string; width?: number; height?: number };
  return o.url ? { url: o.url, width: Number(o.width) || 1000, height: Number(o.height) || 1000 } : null;
};

/**
 * Puts a venue's map and its seats into the shared seat store (and the tables the helpers below read), whatever they came from: an event's ticket groups or a
 * package's tickets. This is the one place a seat source plugs into the map experience (the season page, the single-event page and the package page all end here),
 * so a change to how seats are installed is made once.
 */
export function installSeats(i: {
  map: Record<string, unknown>;
  lookup: Record<string, TicketGroup>;
  offers: Record<string, TicketGroup[]>;
  sectionLookup: Parameters<ReturnType<typeof useSeatmapStore.getState>["setSectionLookupTable"]>[0];
  event: Record<string, unknown>;
  maxSeats: number;
}) {
  const st = useSeatmapStore.getState();
  st.setData((i.map.mapping ?? null) as SeatmapMapping | null);
  st.setBackground(toBackground(i.map.background));
  if (i.map.id != null) st.setSeatmapId(i.map.id as number);
  if (i.map.seat_border_radius != null) st.setSeatBorderRadius(Number(i.map.seat_border_radius));
  if (i.map.max_scale != null) st.setMaxScale(Number(i.map.max_scale));
  base = { lookup: i.lookup, offers: i.offers, sections: (((i.map.mapping ?? {}) as SeatmapMapping).sections ?? {}) as NonNullable<SeatmapMapping["sections"]> };
  st.setSeatLookupTable(i.lookup);
  st.setSeatOffersLookupTable(i.offers);
  st.setSectionLookupTable(i.sectionLookup);
  const f = useFiltersStore.getState();
  f.setEvent(i.event);
  f.setEventTicketLimit(eventAdminTicketLimit(i.event));
}

/** The full seat tables the map was installed with (every seat, whatever a filter hides), for a map that is not the SVG one. */
export function seatTables() { return base ? { lookup: base.lookup, sections: base.sections } : null; }

const activeLookup = () => listingLookup ?? base?.lookup ?? {};

export function getAccessCodeTokens() {
  return [...accessCodeTokens];
}

/** Restore access-code tokens from the address bar before the first inventory fetch. */
export function hydrateTicketingFromSearch(search: URLSearchParams) {
  const { accessCodeTokens: fromUrl } = parseTicketingSearchParams(search);
  if (fromUrl.length) {
    accessCodeTokens = mergeAccessCodeEntries(accessCodeTokens, fromUrl);
  }
}

export function offerNamesForIds(ids: Array<string | number>) {
  if (!cache || !ids.length) return [];
  const nameById = new Map<string, string>();
  for (const g of cache.groups) {
    const id = g.offer?.id;
    const name = g.offer?.name?.trim();
    if (id != null && name) nameById.set(String(id), name);
  }
  const names: string[] = [];
  for (const id of ids) {
    const name = nameById.get(String(id));
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** Offer names from `?offers=` ids, or from `?access_code=` tokens (`offerId:code`) when no offer id is in the URL. */
export function offerNamesFromSearchParams(search: URLSearchParams) {
  const parsed = parseTicketingSearchParams(search);
  const ids = parsed.offerIds.length
    ? parsed.offerIds
    : parsed.accessCodeTokens.map(offerIdFromAccessToken).filter(Boolean);
  return offerNamesForIds(ids);
}

function visibleGroups(groups: TicketGroup[], sections: NonNullable<SeatmapMapping["sections"]>) {
  return omitHiddenSectionGroups(groups, sections);
}

function unlockedZoneNames() {
  return offersOf().filter((o) => !o.locked).map((o) => o.name);
}

function applyLoadedInventory(
  map: Record<string, unknown>,
  groups: TicketGroup[],
  event: Record<string, unknown>,
  maxSeats: number,
) {
  const sections = (((map.mapping ?? {}) as SeatmapMapping).sections ?? {}) as NonNullable<SeatmapMapping["sections"]>;
  const visible = visibleGroups(groups, sections);
  const seats = createSeatLookupTables(visible, pickedOffers);
  baselineGroups = groups;
  listingLookup = seats.lookupTable;
  installSeats({
    map,
    lookup: seats.lookupTable,
    offers: seats.offersLookupTable,
    sectionLookup: createSectionLookupTable(visible),
    event,
    maxSeats,
  });
}

/** Rebuild seat lookups from cache without resetting the venue mapping (avoids a flash of every open seat). */
function syncSeatTablesFromGroups() {
  if (!cache || !base) return;
  const visible = visibleGroups(cache.groups, base.sections);
  const seats = createSeatLookupTables(visible, pickedOffers);
  baselineGroups = cache.groups;
  listingLookup = seats.lookupTable;
  base = { lookup: seats.lookupTable, offers: seats.offersLookupTable, sections: base.sections };
  const st = useSeatmapStore.getState();
  st.setSeatLookupTable(seats.lookupTable);
  st.setSeatOffersLookupTable(seats.offersLookupTable);
}

/** Refetch listing inventory for offer/access filters; map paint stays on baseline. Party size is applied on the client (`listingsFor`, `applyAvailability`), not via API quantity. */
export async function refreshListingInventory(
  event: Record<string, unknown>,
  filters: TicketingFilters,
) {
  if (!cache || !process.env.NEXT_PUBLIC_API) return;
  const tokens = filters.accessCodeTokens ?? accessCodeTokens;
  const merged = {
    ...filters,
    quantity: 0,
    offerIds: [],
    accessCodeTokens: tokens,
  };
  if (ticketGroupInventoryKey(event, merged) === lastTicketGroupInventoryKey) {
    return;
  }
  const res = await fetchTicketGroupInventory(event, {
    ...filters,
    quantity: 0,
    offerIds: [],
    accessCodeTokens: tokens,
  }).catch(() => null);
  const inv = parseTicketGroupInventory(res?.data);
  const next = finalizeUnlockedInventory(
    withGaDemo(veteranDemo(worstCase(inv.groups)), cache.map),
    tokens,
  );
  if (next.length > 0) {
    cache = { ...cache, groups: next };
    baselineGroups = next;
    applyLoadedInventory(cache.map, next, cache.event, lastMax);
    return;
  }
  reinstall();
}

/** The price levels the map is coloured by: each real price with the seats still open at it, from the seat table the map was installed with. */
export function levelsOf(lookup: Record<string, TicketGroup>) {
  return priceLevelsFromSeatLookup(lookup);
}

/** Loads the map and seats once `enabled` turns true (the map is about 10 MB, so the page waits until it is near). */
export function useSeasonSeats({ event, title, venue, maxSeats, enabled, saved: forceSaved }: { event: SeasonEventRef | null; title: string; venue: string; maxSeats: number; enabled: boolean; saved?: boolean }) {
  const key = event ? `${event.slug}/${event.code}` : "";
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error">(cache && cache.key === key ? "ready" : "idle");
  const [groups, setGroups] = useState<TicketGroup[]>(cache && cache.key === key ? cache.groups : []);
  const [inventoryScheduled, setInventoryScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [inventorySoldOut, setInventorySoldOut] = useState(false);

  useEffect(() => {
    if (!enabled || !event) return;
    if (typeof window !== "undefined") {
      hydrateTicketingFromSearch(new URLSearchParams(window.location.search));
    }
    let live = true;
    const apply = (c: Loaded) => {
      lastMax = maxSeats;
      applyLoadedInventory(c.map, c.groups, c.event, maxSeats);
    };
    if (cache && cache.key === key) {
      apply(cache); /* the state above already started from the cache */
      return;
    }
    setPhase("loading");
    (async () => {
      try {
        /* no API set: the saved copy of the game (public/map-studio-local/<slug>/<code>), the same three answers the API gives */
        const saved = !process.env.NEXT_PUBLIC_API || forceSaved ? `/map-studio-local/${event.slug}/${event.code}` : "";
        /* the client demo build reads the staged games from public/demo whatever the address says (any other code opens the seated one) */
        const demoFile = (f: string) => `/demo/${{ "event.json": "event", "seatmap.json": "seatmap", "groups.json": "ticketgroups" }[f]}-${snapOf(event.code)}.json`;
        const read = async (f: string) => ({ data: await (await fetch(process.env.NEXT_PUBLIC_DEMO === "true" ? demoFile(f) : `${saved}/${f}`)).json() });
        /* 2026-11-29 faster prices: the downloads the page's HTML already started (seasonPrefetch.ts) are taken over when there are any, each falling back to the API on
           its own if it failed; and the ticket list waits only for the event it needs, not for the big seat map as well */
        const pre = saved ? null : takeSeasonPrefetch(key);
        const wrap = <T,>(p: Promise<T> | undefined, again: () => Promise<{ data: unknown }>) => (p ? p.then((data) => ({ data: data as unknown })).catch(again) : again());
        const evP = saved ? read("event.json") : wrap(pre?.ev, () => getEventByShortCode(event.code, event.slug, ""));
        const mapP = saved ? read("seatmap.json") : wrap(pre?.map, () => getSeatmapByShortCode(event.code, event.slug));
        const askGroups = async () => {
          const e = ((await evP).data as { event?: unknown })?.event;
          return fetchTicketGroupInventory(e, {
            ...BASELINE_INVENTORY_FILTERS,
            accessCodeTokens,
          });
        };
        /* access-code links need a coded inventory request; prefetch never sends codes */
        const preGroups =
          pre?.groups && accessCodeTokens.length === 0 ? pre.groups : undefined;
        const grP = saved ? read("groups.json") : wrap(preGroups, askGroups);
        const [mapRes, evRes, gr] = await Promise.all([mapP, evP, grP]) as [{ data: unknown }, { data: { event?: unknown } }, { data: { ticketGroups?: unknown[] } }];
        const map = ((mapRes.data as { data?: Record<string, unknown> })?.data ?? mapRes.data) as Record<string, unknown>;
        const ev = (evRes.data?.event ?? null) as Record<string, unknown> | null;
        if (!map?.mapping || !ev) throw new Error("no map");
        if (!saved && process.env.NEXT_PUBLIC_API) {
          markTicketGroupInventoryLoaded(ev, {
            ...BASELINE_INVENTORY_FILTERS,
            accessCodeTokens,
          });
        }
        let inv = parseTicketGroupInventory(gr.data);
        const evForResale = (evRes.data?.event ?? null) as { id?: string | number; uuid?: string } | null;
        if (!saved && evForResale) {
          inv = {
            ...inv,
            groups: await withResaleInventory(evForResale, inv.groups, (id) =>
              getResaleTickets(id),
            ),
          };
        }
        const list = finalizeUnlockedInventory(
          withGaDemo(veteranDemo(worstCase(inv.groups)), map),
          accessCodeTokens,
        );
        if (!live) return;
        setInventoryScheduled(inv.scheduled);
        setScheduledAt(inv.scheduledTime);
        setInventorySoldOut(inv.soldOut);
        defaultOffers.clear();
        for (const g of list) if (g.offer?.isDefaultOffer && g.offer.name?.trim()) defaultOffers.add(g.offer.name.trim());
        cache = { key, map, groups: list, event: { venue, name: title, ...ev } };
        apply(cache);
        setGroups(list);
        setPhase("ready");
      } catch {
        if (live) setPhase("error");
      }
    })();
    return () => { live = false; };
  }, [enabled, event, key, maxSeats, title, venue]);

  /* the price levels the map is coloured by: each real price with the seats still open at it */
  const levels = useMemo(() => priceLevelsFromTicketGroups(groups), [groups]);

  const refreshInventory = useCallback(
    async (filters: TicketingFilters) => {
      if (!cache?.event) return;
      await refreshListingInventory(cache.event, {
        ...filters,
        accessCodeTokens: filters.accessCodeTokens ?? accessCodeTokens,
      });
    },
    [key, phase],
  );

  return {
    phase,
    groups,
    levels,
    inventoryScheduled,
    scheduledAt,
    inventorySoldOut,
    refreshInventory,
    eventRecord: cache?.event ?? null,
  };
}

/** A run of seats side by side in one row, all at one price and all still open. */
type Run = { ids: string[]; price: number; rowId: string; sectionId?: string };

/* every run of open seats side by side (same row, same price) that is at least `n` long, from the map's own seat tables as the API gave them */
/** a wheelchair space, by any of the flags the API uses for it */
/** an offer that needs an access code nobody has entered: its seats are not offered in the list (the map shows them with a lock) */
const isLocked = (g: TicketGroup | undefined) => Boolean(g?.offer?.accessCode && !g.offer?.unlocked);
const isAccessible = (g: TicketGroup | undefined) => Boolean(g && (g.accessible || g.accessibleType || g.accessiblityType || g.accessibilityType));

/* The filter on seats. Two separate things: the kind of seat (standard or resale, plus any named offer such as VIP: several can be chosen, none chosen is all of them) and wheelchair spaces
   (on or off). A wheelchair space can be a resale seat too, so it is not a kind. With nothing set the map shows the usual seats (no wheelchair spaces); with wheelchair spaces on it shows only those. */
export type SeatKind = string;
/** offer: only the seats sold as the offer with this name (the offer row over the map); the default offer is one of them, so this is not a seat kind */
export type SeatFilter = { kinds: SeatKind[]; accessible: boolean; offers?: string[] };
export const NO_FILTER: SeatFilter = { kinds: [], accessible: false };
const OFFER = "offer:";
const offerKind = (g: TicketGroup): SeatKind => {
  const n = g.offer?.name?.trim();
  return n && !g.offer?.isDefaultOffer && n.toLowerCase() !== "standard" ? `${OFFER}${n}` : "";
};
export function kindsOf(g: TicketGroup): SeatKind[] {
  const out: SeatKind[] = [g.resale ? "resale" : "standard"];
  const o = offerKind(g);
  if (o) out.push(o);
  return out;
}
const seatOk = (g: TicketGroup, f: SeatFilter) => (f.accessible ? isAccessible(g) : !g.accessible) && (f.kinds.length === 0 || kindsOf(g).some((k) => f.kinds.includes(k))) && (!f.offers?.length || f.offers.includes(g.offer?.name?.trim() ?? ""));
export type SeatKindInfo = { id: SeatKind; label: string; count: number };
const KIND_LABEL: Record<string, string> = { standard: "Standard", resale: "Resale" };
/** the kinds this map has among its ordinary seats, each with how many open seats are of it (standard and resale first, then the named offers) */
export function seatKinds(): SeatKindInfo[] {
  if (!base) return [];
  const by = new Map<SeatKind, number>();
  for (const g of Object.values(base.lookup)) if (g.GA === false && g.price != null && !isAccessible(g) && !isLocked(g)) for (const k of kindsOf(g)) by.set(k, (by.get(k) ?? 0) + 1);
  const fixed = ["standard", "resale"].filter((k) => by.has(k)).map((k) => ({ id: k, label: KIND_LABEL[k], count: by.get(k)! }));
  const offers = [...by.entries()].filter(([k]) => k.startsWith(OFFER)).sort((a, b) => b[1] - a[1]).map(([k, count]) => ({ id: k, label: offerTitle(k.slice(OFFER.length)), count }));
  return [...fixed, ...offers];
}

/** are there any wheelchair spaces on this map (the accessibility filter is only offered when there are) */
/* both answers are cached for the table they were read from: the seat page asks on every render, and each answer walks every seat */
let accCache: { of: unknown; v: boolean } | null = null, mapAccCache: { of: unknown; v: boolean } | null = null;
export function hasAccessible(): boolean {
  if (!base) return false;
  if (accCache?.of !== base.lookup) accCache = { of: base.lookup, v: Object.values(base.lookup).some((g) => g.GA === false && isAccessible(g)) };
  return accCache.v;
}

/** does the venue map have wheelchair spaces at all (on sale or not): the filter is offered whenever it does, and says plainly when none are on sale, so the button never comes and goes from game to game */
export function mapHasAccessible(): boolean {
  const seats = useSeatmapStore.getState().data?.seats as Record<string, { accessible?: boolean; accessibleType?: unknown }> | undefined;
  if (!seats) return false;
  if (mapAccCache?.of !== seats) mapAccCache = { of: seats, v: Object.values(seats).some((s) => s?.accessible || s?.accessibleType) };
  return mapAccCache.v;
}

/** the sections that have wheelchair spaces (a section of them is often a few seats, too small to aim at on the whole map) */
export function accessibleSectionIds(): string[] {
  return [...new Set(runsOf(1, { kinds: [], accessible: true }).map((r) => r.sectionId).filter((x): x is string => !!x))];
}

/** 2026-11-29 two seats are side by side only when their numbers step by one (9 and 10); a jump (9 to 13) is an aisle or a gap, even when the row lists them one after the other.
   Seats without a plain number fall back to their order in the row. */
export function nextTo(a: string, b: string): boolean {
  const x = seatNumberOf(a), y = seatNumberOf(b);
  return !/^\d+$/.test(x) || !/^\d+$/.test(y) || Math.abs(Number(x) - Number(y)) === 1;
}
function eventQuantityCap(fallback: number) {
  return (
    normalizeGlobalTicketLimit(useFiltersStore.getState().eventTicketLimit) ??
    fallback
  );
}

/** Can this contiguous run be bought as `n` tickets under the offer and event limits? */
function runQuantityAllowed(
  run: Run,
  n: number,
  globalMax?: number | null,
): boolean {
  const g = activeLookup()[run.ids[0]];
  if (!g) return false;
  return quantityIsAllowed(
    n,
    limitsFromTicketGroup(g as TicketGroup, globalMax),
  );
}

/** Open seats side by side around `start` in this listing (live lookup + the buyer's picks). */
export function openSeatsTogetherInListing(l: Listing, start: number): number {
  if (l.ga) return Math.max(1, l.ga?.available ?? l.open ?? 1);
  if (l.exact) return l.ids.length;
  const st = useSeatmapStore.getState();
  const live = st.seatLookupTable;
  const mineIds = new Set(st.selectedFromMap.map((g) => String(g.seatId)));
  const at = Math.min(Math.max(0, start), Math.max(0, l.ids.length - 1));
  const on = (k: number) => !!live[l.ids[k]] || mineIds.has(l.ids[k]);
  if (!on(at)) return Math.max(1, l.open);
  let a = at;
  let b = at;
  while (a > 0 && on(a - 1)) a--;
  while (b < l.ids.length - 1 && on(b + 1)) b++;
  return b - a + 1;
}

/** Admin event cap for GA; seated party `maxSeats` must not lower this on mixed maps. */
export function gaEventQuantityCap(): number {
  return eventQuantityCap(
    normalizeGlobalTicketLimit(useFiltersStore.getState().eventTicketLimit) ??
      DEFAULT_GA_TICKET_LIMIT,
  );
}

/** Offer rules ∩ tier inventory left ∩ event cap for one GA tier. */
export function gaTierQuantityLimits(tier: GaTier): QuantityLimits {
  const eventCap = gaEventQuantityCap();
  const left = tier.available;
  const base = limitsFromGaTier(
    {
      cartGroup: tier.group as Record<string, unknown>,
      available: left,
    },
    eventCap,
  );
  if (!base.valid) return base;
  let max = Math.min(base.max, left, eventCap);
  max = Math.floor(max / base.step) * base.step;
  return { ...base, max, valid: base.min <= max };
}

/** GA detail stepper: offer rules ∩ tier inventory left ∩ event cap. */
export function gaListingQuantityLimits(
  listing: Listing,
  tierKey?: string,
): QuantityLimits {
  const tiers = gaTiersOf(listing.sectionId);
  if (!tiers.length) {
    const eventCap = gaEventQuantityCap();
    const left = Math.max(0, listing.ga?.available ?? listing.open ?? 0);
    const max = Math.max(1, Math.min(left, eventCap));
    return { min: 1, max, step: 1, valid: left > 0 };
  }
  const held = useSeatmapStore
    .getState()
    .selectedFromMap.find(
      (g) => g.GA === true && String(g.sectionId) === String(listing.sectionId),
    );
  const heldKey = held
    ? String(held.offer?.id ?? held.offer?.name ?? "ga")
    : undefined;
  const tier =
    tiers.find((t) => t.key === (tierKey ?? heldKey)) ?? tiers[0];
  return gaTierQuantityLimits(tier);
}

/** Min, max, and step for the opened listing's quantity stepper (offer limits ∩ contiguous row ∩ event cap). */
export function listingStepperLimits(
  l: Listing,
  together: number,
  globalMax?: number | null,
): QuantityLimits {
  const eventCap = eventQuantityCap(
    normalizeGlobalTicketLimit(globalMax) ?? DEFAULT_SEATED_TICKET_LIMIT,
  );
  if (l.ga) return gaListingQuantityLimits(l, undefined);
  const g = activeLookup()[l.ids[0]];
  if (!g) {
    const rowCap = Math.max(1, Math.floor(together));
    const max = Math.min(rowCap, eventCap);
    return { min: 1, max, step: 1, valid: max >= 1 };
  }
  const limits = limitsFromTicketGroup(g as TicketGroup, eventCap);
  const cap = Math.max(0, Math.floor(together));
  let max = Math.min(limits.max, eventCap, cap);
  max = Math.floor(max / limits.step) * limits.step;
  const valid = limits.valid && limits.min <= max;
  return { min: limits.min, max, step: limits.step, valid };
}

/** Limit copy under the seated listing stepper. */
export function listingDetailOfferLimitLine(
  l: Listing,
  together: number,
  globalMax?: number | null,
): string | null {
  if (l.ga) return null;
  const g = activeLookup()[l.ids[0]];
  if (!g) return null;
  const limits = listingStepperLimits(l, together, globalMax);
  return offerDetailRestrictionLabel(
    g as TicketGroup,
    limits,
    together,
    globalMax,
  );
}

/** Limit copy under the GA stepper (same rules as seated). */
export function gaDetailOfferLimitLine(
  tier: GaTier | undefined,
  limits: QuantityLimits,
  left: number,
): string | null {
  if (!tier) return null;
  return offerDetailRestrictionLabel(
    tier.group as TicketGroup,
    limits,
    left,
    gaEventQuantityCap(),
    { hideUnconstrainedGaDefault: true },
  );
}

export function clampListingDetailQty(
  l: Listing,
  start: number,
  q: number,
  globalMax?: number | null,
): number {
  if (l.ga) {
    return clampQuantity(q, gaListingQuantityLimits(l, undefined));
  }
  const together = openSeatsTogetherInListing(l, start);
  const limits = listingStepperLimits(l, together, globalMax);
  if (!limits.valid) return Math.max(1, Math.min(q, together));
  return clampQuantity(q, limits);
}

/**
 * Why a party size is unavailable when nothing in listingsFor: per-order cap,
 * offer min/max/step, or null when inventory has no block that long ("None together").
 */
export function seatedPartySizeBlockReason(
  n: number,
  range: PriceRange,
  f: SeatFilter,
  eventLimit: number,
): string | null {
  const cap = eventQuantityCap(eventLimit);
  if (n > cap) {
    return quantityRestrictionRangeLabel({
      min: cap,
      max: cap,
      step: 1,
      valid: true,
    });
  }
  const globalMax = useFiltersStore.getState().eventTicketLimit ?? eventLimit;
  const runs = runsOf(n, f).filter((r) => inRange(r.price, range));
  if (!runs.length) return null;
  if (runs.some((r) => runQuantityAllowed(r, n, globalMax))) return null;
  const g = activeLookup()[runs[0].ids[0]];
  if (!g) return null;
  return quantityRestrictionRangeLabel(
    limitsFromTicketGroup(g as TicketGroup, globalMax),
  );
}

function runsOf(n: number, f: SeatFilter = NO_FILTER): Run[] {
  const st = useSeatmapStore.getState();
  if (!base) return [];
  const out: Run[] = [];
  for (const row of Object.values(st.data?.rows ?? {})) {
    let run: string[] = [];
    let price = -1;
    const flush = () => { if (run.length >= n) out.push({ ids: run, price, rowId: String(row.rowId), sectionId: row.sectionId }); run = []; price = -1; };
    for (const id of row.seats ?? []) {
      const g = activeLookup()[id];
      if (
        g &&
        g.GA === false &&
        !isLocked(g) &&
        !listingStillNeedsAccessCode(
          { cartGroup: g, offerName: g.offer?.name?.trim() },
          unlockedZoneNames(),
        ) &&
        seatOk(g, f) &&
        g.price != null
      ) {
        const unit = ticketGroupUnitPrice(g);
        if (run.length && (unit !== price || !nextTo(run[run.length - 1], String(id)))) flush();
        price = unit;
        run.push(id);
      } else flush();
    }
    flush();
  }
  return out;
}

export type Availability = {
  /** open seats that fit the filter (side by side in groups of the party size, at the price) */
  seats: number;
  /** how many seats fit at each price, for the party size, whatever price is chosen */
  byLevel: Map<number, number>;
  /** how many sections still have seats that fit */
  sections: number;
  /** the price ladder: each real price with the seats that fit at it (for the party size, whatever range is chosen) and the sections they are in */
  tiers: { price: number; seats: number; sections: number }[];
};

/**
 * Shows the filter on the map. Seats that do not fit (not enough side by side for the party, or another price) look taken and cannot be picked, and sections with
 * no fitting seat fade out, so the map itself shows where seats are. Picked seats always stay. With no filter (a party of one at any price) the map is put back as the API gave it.
 */
/** a range of prices a game, both ends included; null is any price */
export type PriceRange = { lo: number; hi: number } | null;
const inRange = (price: number, range: PriceRange) => range == null || (price >= range.lo && price <= range.hi);

function fit(n: number, range: PriceRange, f: SeatFilter = NO_FILTER) {
  const byLevel = new Map<number, number>();
  const secBy = new Map<number, Set<string>>();
  const allowed = new Set<string>();
  const live = new Set<string>();
  const nn = Math.max(1, n);
  const globalMax = useFiltersStore.getState().eventTicketLimit;
  for (const r of runsOf(nn, f)) {
    if (!runQuantityAllowed(r, nn, globalMax)) continue;
    byLevel.set(r.price, (byLevel.get(r.price) ?? 0) + r.ids.length);
    if (r.sectionId) { const set = secBy.get(r.price) ?? new Set<string>(); set.add(r.sectionId); secBy.set(r.price, set); }
    if (inRange(r.price, range)) { r.ids.forEach((id) => allowed.add(id)); if (r.sectionId) live.add(r.sectionId); }
  }
  return { byLevel, allowed, live, secBy };
}

/** The numbers for the panel (no change to the map): how many seats fit, at each price, and in how many sections. */
export function availabilityFor(n: number, range: PriceRange): Availability {
  const { byLevel, allowed, live, secBy } = fit(n, range);
  const tiers = [...byLevel.entries()].sort((a, b) => a[0] - b[0]).map(([price, seats]) => ({ price, seats, sections: secBy.get(price)?.size ?? 0 }));
  return { seats: allowed.size, byLevel, sections: live.size, tiers };
}

/** how many seats are open side by side, at one price, around this seat (0: the seat is not on sale); the page says so when a tap lands on a row too short for the party */
export function togetherAt(seatId: string): number { return runsOf(1).find((r) => r.ids.includes(seatId))?.ids.length ?? 0; }

export function applyAvailability(n: number, range: PriceRange, f: SeatFilter = NO_FILTER): void {
  const st = useSeatmapStore.getState();
  if (!base || !st.data) return;
  const { allowed, live } = fit(n, range, f);
  mapFilter = f;
  /* 2026-11-29 a ticket type behind a code, picked in the row over the map, shows where its seats are: they stay on the map (with their lock) and their sections stay lit */
  if (f.offers?.length) for (const row of Object.values(st.data.rows ?? {})) for (const id of row.seats ?? []) {
    const g = base.lookup[String(id)];
    if (g && g.GA === false && isLocked(g) && f.offers.includes(g.offer?.name?.trim() ?? "") && inRange(ticketGroupUnitPrice(g), range)) { allowed.add(String(id)); if (row.sectionId != null) live.add(String(row.sectionId)); }
  }
  /* a general-admission area sold as a picked ticket type stays lit too */
  for (const a of gaAreas()) if (gaMatches(a, f)) live.add(a.sectionId);
  const picked = st.selectedFromMap;
  picked.forEach((g) => { if (g.seatId != null) allowed.add(String(g.seatId)); });
  picked.forEach((g) => { if (g.sectionId != null) live.add(String(g.sectionId)); });

  /* an offer picked in the row over the map narrows the map like a kind: only that offer's seats stay on sale, and sections without one go grey */
  const narrowed = f.kinds.length > 0 || f.accessible || !!f.offers?.length;
  const unfiltered = n <= 1 && range == null && !narrowed;
  const lookup: Record<string, TicketGroup> = {};
  const offers: Record<string, TicketGroup[]> = {};
  for (const id of unfiltered ? Object.keys(base.lookup) : allowed) {
    if (base.lookup[id]) lookup[id] = base.lookup[id];
    if (base.offers[id]) offers[id] = base.offers[id];
  }
  const sections: NonNullable<SeatmapMapping["sections"]> = {};
  const hidden: Record<string, true> = {};
  for (const [sid, sec] of Object.entries(base.sections)) {
    /* a kind or wheelchair filter greys every section without a seat of that kind, general admission included */
    const dim = !unfiltered && (narrowed || (sec.rows?.length ?? 0) > 0) && !live.has(sid);
    sections[sid] = dim ? { ...sec, fill: UNAVAILABLE, coverFill: UNAVAILABLE } : sec;
    /* a section the filter hides is not sold out when it has seats the filter leaves out: the hover says so */
    if (dim) {
      const rows = sec.rows ?? [];
      const hasSeats = rows.length === 0 || rows.some((rid) => (st.data?.rows?.[rid]?.seats ?? []).some((id) => base!.lookup[String(id)]));
      if (hasSeats) hidden[sid] = true;
    }
  }
  const reason = !narrowed ? "None at this price" : f.offers?.length && !range && !f.kinds.length && !f.accessible ? (f.offers.length === 1 ? `Not sold as ${offerTitle(f.offers[0])}` : "None of these ticket types") : range || f.kinds.length ? "None match these filters" : "No wheelchair spaces";
  st.setSectionFilter(unfiltered ? null : { reason, hidden });
  st.setSeatLookupTable(lookup);
  st.setSeatOffersLookupTable(offers);
  st.setData({ ...st.data, sections });
}

/* where the middle of the venue is (the average of every seat), cached for the seat table it was worked out from, so a listing can say how close to the action it is */
let centreCache: { seats: unknown; x: number; y: number } | null = null;
function venueCentre() {
  const seats = useSeatmapStore.getState().data?.seats;
  if (!seats) return { x: 0, y: 0 };
  if (centreCache?.seats === seats) return centreCache;
  let sx = 0, sy = 0, n = 0;
  for (const t of Object.values(seats)) { sx += t.cx; sy += t.cy; n++; }
  centreCache = { seats, x: n ? sx / n : 0, y: n ? sy / n : 0 };
  return centreCache;
}
const distOf = (ids: string[]) => {
  const c = venueCentre();
  const seats = useSeatmapStore.getState().data?.seats;
  let sx = 0, sy = 0, n = 0;
  for (const id of ids) { const t = seats?.[id]; if (t) { sx += t.cx; sy += t.cy; n++; } }
  return n ? Math.hypot(sx / n - c.x, sy / n - c.y) : 0;
};

/**
 * Where in a row of open seats `n` seats are taken, so the seats left over can still be sold. The old rule took the middle, which leaves a stub on each side: one seat there is a seat
 * nobody can buy for a party of two or more, and it may never sell. So: never leave exactly one seat on either side (nothing, or two or more); and among the starts that do not, take
 * from an end of the run (what is left stays one block, the easiest to sell), the end nearer the middle of the venue when both ends work. If no start avoids a stub (an odd run for an
 * even party), the end nearer the middle, so the stub at least sits at the edge of the run, never inside it.
 */
export function bestStart(ids: string[], n: number): number {
  const max = Math.max(0, ids.length - Math.max(1, n));
  if (max === 0) return 0;
  const at = (s: number) => distOf(ids.slice(s, s + Math.max(1, n)));
  const clean = (s: number) => s !== 1 && max - s !== 1;
  const ends = [0, max].filter(clean);
  if (ends.length) return ends.length === 2 ? (at(0) <= at(max) ? 0 : max) : ends[0];
  const inner = Array.from({ length: max + 1 }, (_, s) => s).filter(clean);
  if (inner.length) return inner.sort((a, b) => at(a) - at(b))[0];
  return at(0) <= at(max) ? 0 : max;
}

/* the seats must be in the seat table to be clickable whatever the filter hides; the table is only replaced when one is missing, since a new table makes the map player
   take in the whole inventory again (tens of milliseconds of work on every pick) */
function ensureInTable(ids: string[]) {
  const st = useSeatmapStore.getState();
  if (!base || ids.every((id) => st.seatLookupTable[id] === base!.lookup[id])) return;
  const lookup = { ...st.seatLookupTable };
  ids.forEach((id) => { lookup[id] = base!.lookup[id]; });
  st.setSeatLookupTable(lookup);
}

/** Selects the seats, makes them clickable whatever the filter hides, and flies the map to them. */
function takeSeats(ids: string[], sectionId?: string, refocus = true) {
  const st = useSeatmapStore.getState();
  if (!base) return;
  st.resetMapSelection();
  ensureInTable(ids);
  ids.forEach((id) => st.selectSpecificSeat(id, base!.lookup[id]));
  if (sectionId && refocus) st.requestFocusSeats(sectionId, ids, true); // a listing was chosen: its seats go to the middle of the map
}

/**
 * Picks `n` seats side by side in one row, within the price range when one is given, puts them in the selection (replacing it) and zooms the map to them.
 * Returns false when no row has that many together.
 */
export function pickTogether(n: number, range: PriceRange, f: SeatFilter = NO_FILTER): boolean {
  if (!base) return false;
  /* the tidiest fit: the shortest run that is long enough, so a row is not split into a stub */
  const best = runsOf(n, f).filter((r) => inRange(r.price, range)).sort((a, b) => a.ids.length - b.ids.length)[0];
  if (!best) return false;
  const start = bestStart(best.ids, n);
  takeSeats(best.ids.slice(start, start + n), best.sectionId);
  return true;
}

/** One place to sit: a row of seats side by side at one price, with enough for the party; or, for a group that cannot sit in one row, seats in two or three rows of one section. */
export type Listing = {
  key: string; ids: string[]; price: number; section: string; row: string; sectionId?: string; seats: string;
  /** the kinds of seat it is (standard, resale, named offers) */
  kinds: SeatKind[];
  /** the name of the offer these seats are sold under; left out for the default one ("Standard Admission"), which never gets a badge */
  offerName?: string;
  /** how many seats are open in the row at this price */
  open: number;
  /** how far the seats are from the middle of the venue, in map units (smaller is closer) */
  dist: number;
  /** a blend of price and closeness, smaller is a better match */
  score: number;
  /** taking the seats leaves one seat on its own beside them, one nobody can buy with a party of two or more (a row that has to be taken that way ranks lower) */
  stub?: boolean;
  /** seats in several rows: each row with its seats (the group does not fit in one) */
  parts?: { row: string; seats: string; ids: string[] }[];
  /** the seats are exactly `ids` (nothing to slide along) */
  exact?: boolean;
  /** "Any" number of tickets: `ids` is every open seat of the row at this price, together or not, and the buyer picks as many of them as they like */
  any?: boolean;
  /** general admission: a standing or open area with no seats; `available` tickets are left, the buyer picks how many (ids is empty) */
  ga?: { available: number };
};
export type ListingSort = "match" | "low" | "high" | "close";

/* "15–23" for a run of seat numbers, "3, 7, 9" when they are not in a row */
export const seatRange = (nums: number[]) => {
  const s = [...nums].sort((a, b) => a - b);
  if (s.length === 0) return "";
  return s.every((v, i) => i === 0 || v === s[i - 1] + 1) ? (s.length === 1 ? String(s[0]) : `${s[0]}–${s[s.length - 1]}`) : s.join(", ");
};
/** the seat number printed on a seat ("2"), for drawing a row seat by seat */
export const seatNumberOf = (id: string) => String(useSeatmapStore.getState().data?.seats?.[id]?.seatNumber ?? "");
const numsOf = (ids: string[]) => ids.map((id) => Number(useSeatmapStore.getState().data?.seats?.[id]?.seatNumber)).filter((v) => !Number.isNaN(v));

/** how far along its row a listing's seats can slide, and the seat numbers `n` seats from `start` come to ("2–3") */
export const slideMax = (l: Listing, n: number) => (l.exact ? 0 : Math.max(0, l.ids.length - Math.max(1, n)));
export const seatsAt = (l: Listing, n: number, start: number) => seatRange(numsOf(l.ids.slice(start, start + Math.max(1, n))));

export type ListingsForOpts = { respectOfferLimits?: boolean };

/** Every row with `n` seats side by side (at the price, when one is chosen), in the order asked: the best match (price and closeness together), cheapest, dearest or closest to the middle. */
export function listingsFor(
  n: number,
  range: PriceRange,
  sort: ListingSort,
  f: SeatFilter = NO_FILTER,
  opts?: ListingsForOpts,
): Listing[] {
  if (!base) return [];
  const nn = Math.max(1, n);
  const globalMax = useFiltersStore.getState().eventTicketLimit;
  const respectOffers = opts?.respectOfferLimits !== false;
  const out: Listing[] = runsOf(nn, f)
    .filter(
      (r) =>
        inRange(r.price, range) &&
        (!respectOffers || runQuantityAllowed(r, nn, globalMax)),
    )
    .map((r) => {
    const g = activeLookup()[r.ids[0]];
    /* the seats you would get: the ones pickListing takes (see bestStart) */
    const start = bestStart(r.ids, nn);
    const mid = r.ids.slice(start, start + nn);
    return { key: `${r.rowId}-${r.price}-${r.ids[0]}`, ids: r.ids, price: r.price, sectionId: r.sectionId, offerName: g?.offer?.name?.trim() && !g.offer.isDefaultOffer ? offerTitle(g.offer.name.trim()) : undefined, section: String(g?.sectionName || g?.sectionNumber || "?"), row: String(g?.rowName || g?.rowNumber || "?"), seats: seatRange(numsOf(mid)), kinds: g ? kindsOf(g) : [], open: r.ids.length, dist: distOf(mid), score: 0, stub: start === 1 || r.ids.length - nn - start === 1 };
  });
  /* general-admission areas with room for the group join the list (a GA area has no seats, so it sits halfway for closeness) */
  const ga = gaListingsFor(nn, range, f, opts);
  if (ga.length) { const ds = out.map((l) => l.dist); const mid = ds.length ? (Math.min(...ds) + Math.max(...ds)) / 2 : 0; ga.forEach((l) => { l.dist = mid; }); out.push(...ga); }
  /* the best match: cheaper and closer are both better, each measured against the range this list covers */
  const lo = (k: "price" | "dist") => Math.min(...out.map((l) => l[k])), hi = (k: "price" | "dist") => Math.max(...out.map((l) => l[k]));
  if (out.length) {
    const pl = lo("price"), ph = hi("price"), dl = lo("dist"), dh = hi("dist");
    out.forEach((l) => { l.score = 0.55 * ((l.price - pl) / (ph - pl || 1)) + 0.45 * ((l.dist - dl) / (dh - dl || 1)) + (l.stub ? 0.12 : 0); });
  }
  const tie = (a: Listing, b: Listing) => a.section.localeCompare(b.section, undefined, { numeric: true }) || a.row.localeCompare(b.row, undefined, { numeric: true });
  return out.sort((a, b) => (sort === "match" ? a.score - b.score : sort === "low" ? a.price - b.price : sort === "high" ? b.price - a.price : a.dist - b.dist) || tie(a, b));
}

/** "Any" number of tickets: every row with open seats, as one listing per price, whether the seats are side by side or not. The buyer picks as many of them as they like. */
export function rowListingsFor(range: PriceRange, sort: ListingSort, f: SeatFilter = NO_FILTER): Listing[] {
  const st = useSeatmapStore.getState();
  if (!base) return [];
  const out: Listing[] = [];
  for (const row of Object.values(st.data?.rows ?? {})) {
    const by = new Map<number, string[]>();
    for (const id of row.seats ?? []) {
      const g = base.lookup[id];
      if (g && g.GA === false && !isLocked(g) && seatOk(g, f) && g.price != null) {
        const unit = ticketGroupUnitPrice(g);
        if (inRange(unit, range)) by.set(unit, [...(by.get(unit) ?? []), id]);
      }
    }
    for (const [price, ids] of by) {
      const g = base.lookup[ids[0]];
      out.push({ key: `any-${row.rowId}-${price}`, ids, price, sectionId: row.sectionId, offerName: g?.offer?.name?.trim() && !g.offer.isDefaultOffer ? offerTitle(g.offer.name.trim()) : undefined, section: String(g?.sectionName || g?.sectionNumber || "?"), row: String(g?.rowName || g?.rowNumber || "?"), seats: seatRange(numsOf(ids)), kinds: g ? kindsOf(g) : [], open: ids.length, dist: distOf(ids), score: 0, any: true, exact: true });
    }
  }
  if (out.length) {
    const lo = (k: "price" | "dist") => Math.min(...out.map((l) => l[k])), hi = (k: "price" | "dist") => Math.max(...out.map((l) => l[k]));
    const pl = lo("price"), ph = hi("price"), dl = lo("dist"), dh = hi("dist");
    out.forEach((l) => { l.score = 0.55 * ((l.price - pl) / (ph - pl || 1)) + 0.45 * ((l.dist - dl) / (dh - dl || 1)); });
  }
  const tie = (a: Listing, b: Listing) => a.section.localeCompare(b.section, undefined, { numeric: true }) || a.row.localeCompare(b.row, undefined, { numeric: true });
  return out.sort((a, b) => (sort === "match" ? a.score - b.score : sort === "low" ? a.price - b.price : sort === "high" ? b.price - a.price : a.dist - b.dist) || tie(a, b));
}

/* 2026-11-28 rule: a pick is one row. Seats of different rows or sections are never picked together; the row a seat is in, from the map's own rows (cached per map) */
let rowCache: { of: unknown; by: Map<string, string> } | null = null;
export function rowIdOf(seatId: string): string | null {
  const rows = useSeatmapStore.getState().data?.rows;
  if (!rows) return null;
  if (rowCache?.of !== rows) {
    const by = new Map<string, string>();
    for (const row of Object.values(rows)) for (const id of row.seats ?? []) by.set(String(id), `${row.sectionId}|${row.rowId}`);
    rowCache = { of: rows, by };
  }
  return rowCache.by.get(String(seatId)) ?? null;
}
/** the seats that share a row with `anchor` (the rest are dropped) */
/** 2026-11-29 is the seat right next to the picked seats in their row (one seat past either end of them), so adding it keeps the pick side by side */
export function besidePick(picked: string[], seatId: string): boolean {
  const r = rowIdOf(seatId);
  if (r == null || !picked.length || picked.some((id) => rowIdOf(id) !== r)) return false;
  const row = Object.values(useSeatmapStore.getState().data?.rows ?? {}).find((x) => (x.seats ?? []).some((id) => String(id) === String(seatId)));
  const order = (row?.seats ?? []).map(String), at = (id: string) => order.indexOf(String(id));
  const idx = picked.map(at).filter((i) => i >= 0), i = at(seatId);
  if (i < 0 || idx.length !== picked.length) return false;
  const lo = Math.min(...idx), hi = Math.max(...idx);
  return (i === lo - 1 && nextTo(seatId, order[lo])) || (i === hi + 1 && nextTo(seatId, order[hi]));
}
export const inRowOf = (ids: string[], anchor: string) => { const r = rowIdOf(anchor); return r == null ? ids : ids.filter((id) => rowIdOf(id) === r); };

/** Any number of tickets: a seat of an "any" listing is picked, or taken out if it already was. Seats of another row are dropped (one row at a time); the map rings the picks. */
export function toggleInListing(l: Listing, seatId: string) {
  const st = useSeatmapStore.getState();
  if (!base || !l.ids.includes(seatId)) return;
  const have = st.selectedFromMap.map((g) => String(g.seatId)).filter((id) => l.ids.includes(id));
  const next = (have.includes(seatId) ? have.filter((id) => id !== seatId) : [...have, seatId]).sort((a, b) => l.ids.indexOf(a) - l.ids.indexOf(b));
  reselect(next);
  if (next.length && l.sectionId != null) st.requestFocusSeats(String(l.sectionId), next);
}

/** the longest run of seats side by side that fits the filters (0 when there is none), for telling a group how many could sit together */
export function longestRun(range: PriceRange, f: SeatFilter = NO_FILTER): number {
  return runsOf(1, f).filter((r) => inRange(r.price, range)).reduce((m, r) => Math.max(m, r.ids.length), 0);
}

/* the most seats any one row of the venue has (sold or not): a group bigger than this can never sit in one row, so only then may a pick span rows (the one-row rule's
   single exception, 2026-11-28). Cached per map. */
let capCache: { of: unknown; v: number } | null = null;
export function maxRowCapacity(): number {
  const rows = useSeatmapStore.getState().data?.rows;
  if (!rows) return 0;
  if (capCache?.of !== rows) capCache = { of: rows, v: Object.values(rows).reduce((m, r) => Math.max(m, (r.seats ?? []).length), 0) };
  return capCache.v;
}

/** For a group no single row can hold: seats in two or three rows of one section at one price (the longest runs first, at least two seats in each), nearest the middle first. */
export function splitListingsFor(n: number, range: PriceRange, f: SeatFilter = NO_FILTER): Listing[] {
  if (!base || n < 3) return [];
  const bySection = new Map<string, Run[]>();
  for (const r of runsOf(2, f).filter((r) => inRange(r.price, range))) {
    const k = `${r.sectionId ?? ""}|${r.price}`;
    bySection.set(k, [...(bySection.get(k) ?? []), r]);
  }
  const out: Listing[] = [];
  for (const [k, runs] of bySection) {
    let left = n;
    const take: { run: Run; count: number }[] = [];
    for (const r of [...runs].sort((a, b) => b.ids.length - a.ids.length)) {
      if (left <= 0 || take.length === 3) break;
      let c = Math.min(r.ids.length, left);
      if (left - c === 1) c -= 1;
      if (c < 2) continue;
      take.push({ run: r, count: c });
      left -= c;
    }
    if (left > 0 || take.length < 2) continue;
    const parts = take.map(({ run, count }) => {
      const start = bestStart(run.ids, count);
      const ids = run.ids.slice(start, start + count);
      const g = base!.lookup[run.ids[0]];
      return { row: String(g?.rowName || g?.rowNumber || "?"), seats: seatRange(numsOf(ids)), ids };
    });
    const first = base.lookup[take[0].run.ids[0]];
    const ids = parts.flatMap((p) => p.ids);
    out.push({ key: `split-${k}`, ids, price: take[0].run.price, sectionId: take[0].run.sectionId, section: String(first?.sectionName || first?.sectionNumber || "?"), row: `Rows ${parts.map((p) => p.row).join(" + ")}`, seats: parts.map((p) => p.seats).join(" + "), kinds: first ? kindsOf(first) : [], open: take.reduce((a, t) => a + t.run.ids.length, 0), dist: distOf(ids), score: 0, parts, exact: true });
  }
  return out.sort((a, b) => a.price - b.price || a.dist - b.dist).slice(0, 12);
}

/** Puts the listing's seats into the selection (replacing it): `n` seats from `start` along its row (the middle by default), or exactly its seats for a split one; the map flies to them. */
export function pickListing(l: Listing, n: number, start?: number, refocus = true) {
  if (!base) return;
  let ids = l.ids;
  if (!l.exact) {
    const max = slideMax(l, n);
    const at = start == null ? bestStart(l.ids, n) : Math.min(Math.max(start, 0), max);
    ids = l.ids.slice(at, at + Math.max(1, n));
  }
  takeSeats(ids, l.sectionId, refocus);
}

/** The picked seats as places to sit: seats in one row are one entry ("Sec F · Row 17 · Seats 32–35"), so eight seats read as two or three lines, not eight. */
export type SeatGroup = { key: string; section: string; row: string; seats: string; count: number; price: number; accessible: boolean; /** the ticket type when it is not the usual one (a Veteran price on one seat of two) */ offer?: string; /** general admission: no row or seats */ ga?: boolean };
export function groupSeats(seats: TicketGroup[]): SeatGroup[] {
  const by = new Map<string, { section: string; row: string; nums: number[]; price: number; count: number; accessible: boolean; ga?: boolean; offer?: string }>();
  for (const g of seats) {
    if (g.GA === true) {
      const unit = ticketGroupUnitPrice(g);
      const section = String(g.sectionName || g.sectionNumber || "?"), k = `ga|${section}|${unit}`;
      const e = by.get(k) ?? { section, row: "", nums: [], price: unit, count: 0, accessible: false, ga: true };
      e.count += g.quantity || 1;
      by.set(k, e);
      continue;
    }
    const section = String(g.sectionName || g.sectionNumber || "?"), row = String(g.rowName || g.rowNumber || "?");
    const acc = isAccessible(g);
    const offer = g.offer?.name?.trim() && !g.offer.isDefaultOffer ? offerTitle(g.offer.name.trim()) : undefined;
    const unit = ticketGroupUnitPrice(g);
    const k = `${section}|${row}|${unit}|${acc ? "a" : ""}|${offer ?? ""}`; // seats sold as different ticket types are different lines, even at one price
    const e = by.get(k) ?? { section, row, nums: [], price: unit, count: 0, accessible: acc, offer };
    const num = Number(g.seatNumber);
    if (!Number.isNaN(num)) e.nums.push(num);
    e.count += 1;
    by.set(k, e);
  }
  return [...by.entries()].map(([key, e]) => ({ key, section: e.section, row: e.row, seats: seatRange(e.nums), count: e.count, price: e.price, accessible: e.accessible, ga: e.ga, offer: e.offer }));
}


/* put these seats (all in one row) into the selection, replacing it; they must be clickable on the map, so they go back in the seat table whatever the filter hides */
export function reselect(ids: string[]) {
  const st = useSeatmapStore.getState();
  if (!base) return;
  /* a seat that stays in the pick keeps the ticket type the buyer gave it (a seat that leaves it, and a seat that joins, start as the usual one) */
  const chosen = new Map(st.selectedFromMap.filter((g) => g.GA !== true && g.offer?.id != null && g.offer.id !== base!.lookup[String(g.seatId)]?.offer?.id).map((g) => [String(g.seatId), g]));
  st.resetMapSelection();
  ensureInTable(ids);
  ids.forEach((id) => st.selectSpecificSeat(id, chosen.get(id) ?? base!.lookup[id]));
}

/** the ticket types one seat can be bought as, open ones only (a type behind a code is not named until the code is entered), cheapest first, each with the group that sells it */
export type SeatOffer = { id: string | number; name: string; price: number; group: TicketGroup };
export function seatOffers(seatId: string): SeatOffer[] {
  if (!cache) return [];
  const out = new Map<string, SeatOffer>();
  for (const g of cache.groups) {
    if (g.GA !== false || g.price == null || isLocked(g) || g.offer?.id == null) continue;
    if (!seatOk(g, mapFilter)) continue;
    if (![g.seatId, ...((g as { seatIds?: unknown[] }).seatIds ?? [])].some((x) => x != null && String(x) === seatId)) continue;
    const k = String(g.offer.id), was = out.get(k);
    const unit = ticketGroupUnitPrice(g);
    if (!was || unit < was.price) out.set(k, { id: g.offer.id, name: offerTitle(g.offer.name?.trim() || "Standard"), price: unit, group: g });
  }
  return [...out.values()].sort((a, b) => a.price - b.price);
}
const rowNo = (r: Run) => Number.parseFloat(String(base?.lookup[r.ids[0]]?.rowNumber ?? base?.lookup[r.ids[0]]?.rowName ?? "")) || 0;

/** The visitor tapped a section: pick the best `n` seats side by side in it (the widest block, so there is room to move), within the price range. False when none fit. */
export function pickBestInSection(sectionId: string, n: number, range: PriceRange): boolean {
  const run = runsOf(Math.max(1, n)).filter((r) => r.sectionId === sectionId && inRange(r.price, range)).sort((a, b) => b.ids.length - a.ids.length || rowNo(a) - rowNo(b))[0];
  if (!run) return false;
  const start = bestStart(run.ids, n);
  reselect(run.ids.slice(start, start + n));
  return true;
}

/** Move the picked group one seat along its row ("seat"), or to the next or previous row of the same section and price ("row"). Returns false at an edge. */
export function nudge(axis: "seat" | "row", dir: -1 | 1): boolean {
  const st = useSeatmapStore.getState();
  const picked = st.selectedFromMap.map((g) => String(g.seatId));
  if (!base || picked.length === 0) return false;
  const n = picked.length;
  const runs = runsOf(n);
  const here = runs.find((r) => picked.every((id) => r.ids.includes(id)));
  if (!here) return false;
  if (axis === "seat") {
    const start = here.ids.indexOf(picked[0]) + dir;
    if (start < 0 || start + n > here.ids.length) return false;
    reselect(here.ids.slice(start, start + n));
    return true;
  }
  const mates = runs.filter((r) => r.sectionId === here.sectionId && r.price === here.price).sort((a, b) => rowNo(a) - rowNo(b));
  /* the nearest stretch in a different row: rows can break into several stretches where seats are taken, so "next" means the next row number, not the next stretch */
  const cur = rowNo(here);
  const beyond = mates.filter((r) => (dir > 0 ? rowNo(r) > cur : rowNo(r) < cur));
  const next = dir > 0 ? beyond[0] : beyond[beyond.length - 1];
  if (!next) return false;
  const start = Math.min(Math.max(0, here.ids.indexOf(picked[0])), next.ids.length - n);
  reselect(next.ids.slice(start, start + n));
  return true;
}


/* ---- offers: what the seats are sold as. The open ones are seat kinds (offer:<name>, see seatKinds); the ones behind a code are listed here until a code opens them. ---- */

export type OfferInfo = { name: string; color?: string; count: number; from: number | null; locked: boolean; description?: string };

/** the other offers the same seats are sold under (open ones only; a code-only offer is not named), with their price for these seats, for the listing's details */
export function alsoSoldAs(ids: string[], current?: string): { name: string; price: number | null }[] {
  if (!cache || !ids.length) return [];
  const want = new Set(ids.map(String)), out = new Map<string, number | null>();
  for (const g of cache.groups) {
    const name = g.offer?.name?.trim();
    if (!name || isOfferHidden(g.offer) || isConnectedCatalogOffer(g.offer) || offerTitle(name) === current?.trim() || (!current && g.offer?.isDefaultOffer) || isLocked(g)) continue;
    const seats = [g.seatId, ...((g as { seatIds?: unknown[] }).seatIds ?? [])].filter((x) => x != null).map(String);
    if (!seats.some((id) => want.has(id))) continue;
    const p = g.price == null ? null : ticketGroupUnitPrice(g), was = out.get(name);
    out.set(name, was == null ? p : p == null ? was : Math.min(was, p));
  }
  return [...out].map(([name, price]) => ({ name, price }));
}

/* DEV ONLY (?data=worst): the same listings with the longest names real ones reach (break-ui test). Changes the data at the boundary, never the components;
   off in production builds and without the address flag. */
const WORST_OFFERS: Record<string, string> = {
  "Standard Admission": "Season Ticket Member Presale – Family Four-Pack (Includes Parking)",
  "HUMANE SOCIETY FUNDRAISER": "HUMANE SOCIETY OF GREATER NIAGARA ANNUAL FUNDRAISER NIGHT",
};
/* DEV ONLY (?data=veteran): every reserved seat is also sold as a "Veteran" ticket at 20% off, to try one seat of two bought under a different ticket type. Off in production builds. */
function veteranDemo(list: TicketGroup[]): TicketGroup[] {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined" || new URLSearchParams(window.location.search).get("data") !== "veteran") return list;
  const offer = { id: "demo-veteran", name: "Veteran", isDefaultOffer: false } as TicketGroup["offer"];
  return [...list, ...list.filter((g) => g.GA === false && g.price != null && !isLocked(g)).map((g) => ({ ...g, id: `${String(g.id)}-vet`, offer, offerIds: ["demo-veteran"], price: Math.round(Number(g.price) * 0.8 * 100) / 100 }) as TicketGroup)];
}
function worstCase(list: TicketGroup[]): TicketGroup[] {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined" || new URLSearchParams(window.location.search).get("data") !== "worst") return list;
  return list.map((g) => {
    const name = g.offer?.name?.trim() ?? "";
    const offer = g.offer && WORST_OFFERS[name] ? { ...g.offer, name: WORST_OFFERS[name] } : g.offer;
    const sec = String(g.sectionName ?? g.sectionNumber ?? "");
    const long = sec === "108" ? { sectionName: "Prime Rib Club – Glass Seats North", rowName: "AA" } : {};
    return { ...g, offer, ...long } as TicketGroup;
  });
}

/** every offer on sale for this game, open and behind a code, with how many seats and the lowest price (seats on the map with a price, wheelchair spaces left out as the list does) */
/** 2026-11-29 does this section hold seats of these ticket types that are still behind a code (they show on the map with a lock, the list leaves them out) */
export function lockedIn(sectionId: string, names: string[]): boolean {
  return !!cache?.groups.some((g) => String(g.sectionId) === sectionId && isLocked(g) && names.includes(g.offer?.name?.trim() ?? ""));
}
/** Keep chip picks when a code unlocks; add newly opened ticket types without dropping the rest. */
export function mergeOfferSelection(selected: string[], opened: string[]) {
  const next = [...selected];
  for (const name of opened) {
    const trimmed = name?.trim();
    if (trimmed && !next.includes(trimmed)) next.push(trimmed);
  }
  if (next.length) return next;
  return opened.map((n) => n?.trim()).filter((n): n is string => Boolean(n));
}

export function offerIdsForNames(names: string[]) {
  if (!cache || !names.length) return [];
  return names
    .map((name) => {
      const group = cache!.groups.find(
        (g) => g.offer?.name?.trim() === name && g.offer?.id != null,
      );
      return group?.offer?.id;
    })
    .filter((x): x is string | number => x != null);
}

/** When ticket types are picked in the offer row, party sizes limited to their min/max/multiple rules; otherwise null (show 1…maxSeats). */
export function allowedPartySizes(f: SeatFilter, maxSeats: number): number[] | null {
  const names = f.offers?.filter(Boolean);
  if (!names?.length || !cache) return null;
  const groups = cache.groups.filter((g) => {
    if (g.price == null || isLocked(g)) return false;
    if (isOfferHidden(g.offer) || isConnectedCatalogOffer(g.offer)) return false;
    const n = g.offer?.name?.trim();
    return Boolean(n && names.includes(n));
  });
  if (!groups.length) return null;
  const choices = partyQuantityChoices(maxSeats, groups, maxSeats);
  return choices.length ? choices : null;
}

export function offersOf(): OfferInfo[] {
  if (!cache) return [];
  const by = new Map<string, OfferInfo & { seats: Set<string>; ga: number }>();
  for (const g of cache.groups) {
    /* 2026-11-29 every ticket type, general admission ones included (counted by tickets left), so each can be picked in the row over the map */
    if (g.price == null || isAccessible(g) || (g.GA !== false && g.GA !== true)) continue;
    if (isOfferHidden(g.offer) || isConnectedCatalogOffer(g.offer)) continue;
    const name = g.offer?.name?.trim();
    if (!name) continue;
    const o = by.get(name) ?? { name, color: (g.offer as { color?: string } | undefined)?.color, count: 0, from: null, locked: isLocked(g), description: g.offer?.description?.trim() || undefined, seats: new Set<string>(), ga: 0 };
    if (g.GA === true) o.ga += Math.max(0, Number(g.availableCount ?? g.quantity ?? 0) || 0); /* GA is a number of tickets left; only reserved seats need the set (a seat can sit in two groups) */
    else for (const id of (g.seatIds as string[] | undefined) ?? []) o.seats.add(String(id));
    const unit = ticketGroupUnitPrice(g);
    o.from = o.from == null ? unit : Math.min(o.from, unit);
    by.set(name, o);
  }
  return [...by.values()].map(({ seats, ga, ...o }) => ({ ...o, count: seats.size + ga })).filter((o) => o.count > 0).sort((a, b) => Number(a.locked) - Number(b.locked) || b.count - a.count);
}

/** shows the seats as the offer with this name (null: each seat as its usual offer); the seat tables are put up again, so the list and the map read that offer's seats and prices */
export function chooseOffer(names: string[]) {
  if (!cache) return;
  const ids = [...new Set(names.map((n) => cache!.groups.find((g) => g.offer?.name?.trim() === n)?.offer?.id).filter((x): x is string | number => x != null))];
  if (ids.join("|") === pickedOffers.join("|")) return;
  pickedOffers = ids;
  if (base) syncSeatTablesFromGroups();
  else reinstall();
}

/** Pick ticket type(s) and paint the map for the current party, price and filters in one step (no full mapping reset). */
export function applyOfferOnMap(names: string[], n: number, range: PriceRange, f: SeatFilter) {
  if (!cache) return;
  const ids = [...new Set(names.map((name) => cache!.groups.find((g) => g.offer?.name?.trim() === name)?.offer?.id).filter((x): x is string | number => x != null))];
  pickedOffers = ids;
  if (base) syncSeatTablesFromGroups();
  else reinstall();
  const offers = names.length ? names : f.offers;
  applyAvailability(n, range, { ...f, offers: offers ?? [] });
}

function reinstall() {
  if (!cache) return;
  applyLoadedInventory(cache.map, cache.groups, cache.event, lastMax);
}

/**
 * A code typed by the buyer: the offers it opens become ordinary seats (on the list, on the map). Returns the names of the offers it opened (none: a wrong code).
 */
/** Pushes cached inventory through `reinstall` (map seat tables and paint). */
export function applyInventoryToMap() {
  reinstall();
}

export async function unlockCode(raw: string, opts?: { deferMapApply?: boolean }): Promise<string[]> {
  const code = raw.trim();
  if (!code || !cache) return [];
  const before = new Set(offersOf().filter((o) => !o.locked).map((o) => o.name));
  const event = cache.event as { id?: string | number; uuid?: string };
  /* one verify per offer: inventory has a row per section/price, not per offer */
  const lockedOffers = new Map<string | number, TicketGroup>();
  for (const g of cache.groups) {
    const id = g.offer?.id;
    if (id == null || !g.offer?.accessCode?.trim()) continue;
    if (!lockedOffers.has(id)) lockedOffers.set(id, g);
  }

  const openedNames = new Set<string>();
  const newTokens: string[] = [];

  for (const group of lockedOffers.values()) {
    const name = group.offer?.name?.trim();
    const ok = await verifyOfferAccessCode({
      offer: group.offer,
      code,
      expected: group.offer?.accessCode ?? undefined,
    });
    if (ok && group.offer?.id != null && name) {
      openedNames.add(name);
      newTokens.push(accessCodeEntry(group.offer.id, code));
    }
  }

  if (!openedNames.size && process.env.NEXT_PUBLIC_API) {
    try {
      const res = await findOffersByAccessCode({ event, code });
      const body = res?.data as
        | { offers?: Array<{ id?: string | number; name?: string }> }
        | undefined;
      for (const offer of body?.offers ?? []) {
        if (offer.id == null || !offer.name?.trim()) continue;
        openedNames.add(offer.name.trim());
        newTokens.push(accessCodeEntry(offer.id, code));
      }
    } catch {
      /* local inventory only */
    }
  }

  if (!newTokens.length) return [];
  accessCodeTokens = mergeAccessCodeEntries(accessCodeTokens, newTokens);

  if (process.env.NEXT_PUBLIC_API && !process.env.NEXT_PUBLIC_DEMO) {
    const fetchFilters = {
      ...BASELINE_INVENTORY_FILTERS,
      accessCodeTokens,
    };
    let list = cache.groups;
    if (
      ticketGroupInventoryKey(event, fetchFilters) !== lastTicketGroupInventoryKey
    ) {
      const res = await fetchTicketGroupInventory(event, fetchFilters).catch(
        () => null,
      );
      if (res?.data) {
        let inv = parseTicketGroupInventory(res.data);
        inv = {
          ...inv,
          groups: await withResaleInventory(event, inv.groups, (id) =>
            getResaleTickets(id),
          ),
        };
        if (inv.groups.length) {
          list = withGaDemo(veteranDemo(worstCase(inv.groups)), cache.map);
        }
      }
    }
    list = finalizeUnlockedInventory(list, accessCodeTokens, openedNames);
    cache = { ...cache, groups: list };
    if (!opts?.deferMapApply) applyLoadedInventory(cache.map, list, cache.event, lastMax);
  } else {
    const list = finalizeUnlockedInventory(
      cache.groups,
      accessCodeTokens,
      openedNames,
    );
    cache = { ...cache, groups: list };
    if (!opts?.deferMapApply) reinstall();
  }

  const openedFromCatalog = offersOf()
    .filter((o) => !o.locked && !before.has(o.name))
    .map((o) => o.name);
  const opened = openedFromCatalog.length
    ? openedFromCatalog
    : [...openedNames];
  const gaOpened = [
    ...new Set(
      cache.groups
        .filter((g) => g.GA === true && openedNames.has(g.offer?.name?.trim() ?? ""))
        .map((g) => g.offer?.name?.trim() ?? "Standard"),
    ),
  ];
  return [...opened, ...gaOpened.filter((n) => !opened.includes(n))];
}

/** Unlock every distinct code (URL deep link or repeated prompts) and paint the map once. */
export async function unlockAccessCodes(codes: string[]): Promise<string[]> {
  const unique = [...new Set(codes.map((c) => c.trim()).filter(Boolean))];
  if (!unique.length || !cache) return [];
  const opened: string[] = [];
  for (const code of unique) {
    const names = await unlockCode(code, { deferMapApply: true });
    opened.push(...names);
  }
  applyInventoryToMap();
  return [...new Set(opened)];
}

/* ---- General admission (2026-11-28) ----
   A GA area (standing room, a club, a lounge) has no seats: it is sold by quantity. Its tickets are the event's ticket groups with GA true; the areas are listed with
   the seats (gaListingsFor), opening one asks how many, and picking puts one GA entry with that quantity in the selection (the store already counts GA by quantity).
   The page is the source of truth for the map too: PlayerSeatmap sends these amounts to the player (inventory message, `ga`). */
/** one kind of ticket in a GA area (an offer: "Standard", "Club Premium"), with its price, how many are left and whether it is behind a code */
export type GaTier = { key: string; name: string; price: number; available: number; locked: boolean; group: TicketGroup };
/** a GA area: its open tiers' lowest price and tickets left together; `tiers` lists every tier (cheapest first), `locked` when nothing open is left but a coded tier is */
export type GaArea = { sectionId: string; name: string; price: number; available: number; offerName?: string; locked: boolean; group: TicketGroup; tiers: GaTier[] };
export function gaAreas(): GaArea[] {
  if (!cache) return [];
  const bySec = new Map<string, Map<string, GaTier>>(), names = new Map<string, string>();
  for (const g of cache.groups) {
    if (g.GA !== true || g.price == null || g.sectionId == null) continue;
    if (isOfferHidden(g.offer) || isConnectedCatalogOffer(g.offer)) continue;
    const sid = String(g.sectionId), key = String(g.offer?.id ?? g.offer?.name ?? "ga"), left = Math.max(0, Number(g.availableCount ?? g.quantity ?? 0) || 0);
    names.set(sid, String(g.sectionName || g.sectionNumber || "General admission"));
    const tiers = bySec.get(sid) ?? new Map<string, GaTier>();
    const unit = ticketGroupUnitPrice(g);
    const t = tiers.get(key) ?? { key, name: g.offer?.name?.trim() ? offerTitle(g.offer.name.trim()) : "Standard", price: unit, available: 0, locked: isLocked(g), group: g };
    t.available += left; t.price = Math.min(t.price, unit);
    tiers.set(key, t); bySec.set(sid, tiers);
  }
  return [...bySec].map(([sid, m]) => {
    const tiers = [...m.values()].sort((a, b) => a.price - b.price);
    const open = tiers.filter((t) => !t.locked && t.available > 0), lead = open[0] ?? tiers[0];
    return { sectionId: sid, name: names.get(sid) ?? "General admission", price: lead.price, available: open.reduce((a, t) => a + t.available, 0), offerName: open.length > 1 || lead.group.offer?.isDefaultOffer || !lead.group.offer?.name?.trim() ? undefined : lead.name,
      locked: !open.length && tiers.some((t) => t.locked && t.available > 0), group: lead.group, tiers };
  });
}
const gaListing = (a: GaArea): Listing => ({ key: `ga-${a.sectionId}`, ids: [], price: a.price, sectionId: a.sectionId, offerName: a.offerName, section: a.name, row: "", seats: "", kinds: a.tiers.filter((t) => !t.locked).map((t) => `${OFFER}${t.name}`), open: a.available, dist: 0, score: 0, exact: true, ga: { available: a.available } });
/** the tiers of a GA area that can be bought now (open, with tickets left), cheapest first */
export const gaTiersOf = (sectionId: string | null | undefined) => (gaAreaOf(sectionId)?.tiers ?? []).filter((t) => !t.locked && t.available > 0);
/** the GA areas with room for `n` (open ones only: one behind a code waits for its code, a sold-out one is not listed), within the price and the filters */
export function gaListingsFor(
  n: number,
  range: PriceRange,
  f: SeatFilter = NO_FILTER,
  opts?: ListingsForOpts,
): Listing[] {
  if (f.accessible) return [];
  const globalMax = useFiltersStore.getState().eventTicketLimit;
  const nn = Math.max(1, n);
  const respectOffers = opts?.respectOfferLimits !== false;
  return gaAreas()
    .filter(
      (a) =>
        !a.locked &&
        inRange(a.price, range) &&
        (!pickedOffers.length ||
          a.tiers.some(
            (t) =>
              t.group.offer?.id != null &&
              pickedOffers.includes(t.group.offer.id),
          )) &&
        (!f.kinds.length ||
          f.kinds.some(
            (k) =>
              k === "standard" ||
              a.tiers.some((t) => k === `${OFFER}${t.name}`),
          )) &&
        a.tiers.some(
          (t) =>
            !t.locked &&
            t.available >= nn &&
            (!respectOffers ||
              quantityIsAllowed(
                nn,
                limitsFromGaTier(
                  {
                    cartGroup: t.group as Record<string, unknown>,
                    available: t.available,
                  },
                  globalMax,
                ),
              )),
        ),
    )
    .map(gaListing);
}
/* the filter the map shows now (applyAvailability), so the map player's GA areas follow the ticket types picked over the map like the reserved seats do */
let mapFilter: SeatFilter = NO_FILTER;
/** is this GA area sold as what the filter asks for: one of the picked ticket types (open or behind a code), and never with the wheelchair filter or a seat kind it lacks */
function gaMatches(a: GaArea, f: SeatFilter): boolean {
  if (f.accessible) return false;
  if (f.kinds.length && !f.kinds.some((k) => k === "standard" || a.tiers.some((t) => k === `${OFFER}${t.name}`))) return false;
  return !f.offers?.length || a.tiers.some((t) => f.offers!.includes(t.group.offer?.name?.trim() ?? "") || f.offers!.includes(t.name));
}
/** the GA areas the map shows on sale now: one the picked ticket types leave out is not sent at all, so the map shows it as not on sale (grey, no tap), never as
    "sold out" (sending it with 0 left made the map call it sold out) */
export function gaShown(): GaArea[] {
  return gaAreas().filter((a) => gaMatches(a, mapFilter));
}
/** the GA area with this page section id, if it is one */
export const gaAreaOf = (sectionId: string | null | undefined) => (sectionId == null ? null : gaAreas().find((a) => a.sectionId === String(sectionId)) ?? null);
export const gaListingOf = (sectionId: string | null | undefined) => { const a = gaAreaOf(sectionId); return a && !a.locked && a.available > 0 ? gaListing(a) : null; };
/** puts `n` tickets of one tier of the GA area in the selection (replacing it) and flies the map to the area. The tier is the one asked for, else the one already
    picked there, else the cheapest open one; `n` is kept within what that tier has left. */
export function pickGa(l: Listing, n: number, tierKey?: string, refocus = true) {
  const a = gaAreaOf(l.sectionId); if (!a) return;
  const st = useSeatmapStore.getState();
  const tiers = gaTiersOf(a.sectionId), held = st.selectedFromMap.find((g) => g.GA === true && String(g.sectionId) === a.sectionId);
  const tier = tiers.find((t) => t.key === tierKey) ?? tiers.find((t) => held && t.key === String(held.offer?.id ?? held.offer?.name ?? "ga")) ?? tiers[0];
  if (!tier) return;
  st.resetMapSelection();
  const q = Math.max(1, Math.min(n, tier.available));
  st.selectGASeats([
    {
      ...tier.group,
      GA: true,
      quantity: q,
      availableCount: tier.available,
      seatId: `ga:${a.sectionId}`,
      sectionId: a.sectionId,
      sectionName: a.name,
      rowName: "",
      price: tier.price,
    },
  ]);
  if (refocus) st.requestFocusSection(a.sectionId);
}

/* TEMPORARY (2026-11-28, dev only): ?ga=demo puts the map's general-admission areas on sale, so GA can be designed on a game whose GA has no capacity or tickets
   yet. The areas are the map's sections with no rows; one each comes out open, nearly sold out, locked (code DEMO) and sold out. Remove once GA is designed. */
function withGaDemo(list: TicketGroup[], map: Record<string, unknown>): TicketGroup[] {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined" || new URLSearchParams(window.location.search).get("ga") !== "demo") return list;
  if (list.some((g) => g.GA === true)) return list;
  const secs = Object.entries(((map.mapping ?? {}) as SeatmapMapping).sections ?? {}).filter(([, s]) => !((s as { rows?: unknown[] }).rows ?? []).length)
    .map(([sid, s]) => ({ sid, name: String((s as { sectionName?: string }).sectionName ?? (s as { sectionNumber?: string }).sectionNumber ?? "") })).filter((x) => x.name).sort((a, b) => a.name.localeCompare(b.name));
  const plan: Record<string, { left: number; price: number; code?: string }> = { "ice-level club": { left: 70, price: 25 }, "standing room only": { left: 6, price: 18 }, "carlsberg lounge": { left: 40, price: 45, code: "DEMO" }, "suite overflow": { left: 0, price: 30 } };
  const cycle = [{ left: 70, price: 25 }, { left: 6, price: 18 }, { left: 40, price: 45, code: "DEMO" }, { left: 0, price: 30 }];
  const demo = secs.map((x, i): TicketGroup => {
    const p = plan[x.name.toLowerCase()] ?? cycle[i % cycle.length];
    return { GA: true, sectionId: x.sid, sectionName: x.name, price: p.price, availableCount: p.left, quantity: p.left, ticketGroupUUID: `ga-demo-${x.sid}`,
      offer: { id: p.code ? "ga-demo-locked" : "ga-demo", name: p.code ? "Lounge Presale" : "Standard Admission", accessCode: p.code ?? null, unlocked: false, isDefaultOffer: !p.code } };
  });
  /* one area with two kinds of ticket, to design the tier choice: the club also sells a premium standing ticket with a drink */
  const club = secs.find((x) => x.name.toLowerCase() === "ice-level club");
  if (club) demo.push({ GA: true, sectionId: club.sid, sectionName: club.name, price: 40, availableCount: 12, quantity: 12, ticketGroupUUID: `ga-demo-${club.sid}-premium`,
    offer: { id: "ga-demo-premium", name: "Club Premium · Drink Included", accessCode: null, unlocked: false, isDefaultOffer: false } });
  return [...list, ...demo];
}

/** Vitest: seed in-memory inventory for offer URL / unlock helpers (no network). */
export function seedSeasonInventoryForTests(
  groups: TicketGroup[],
  event: Record<string, unknown> = { id: 1 },
) {
  cache = {
    key: "vitest",
    map: { mapping: { sections: {}, rows: {}, seats: {} } },
    groups,
    event,
  };
  accessCodeTokens = [];
  pickedOffers = [];
  base = null;
  listingLookup = null;
  baselineGroups = groups;
}

export function resetSeasonInventoryForTests() {
  cache = null;
  accessCodeTokens = [];
  pickedOffers = [];
  base = null;
  listingLookup = null;
  baselineGroups = [];
}
