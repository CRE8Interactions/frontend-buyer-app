import type { GaTier } from "@/app/map-studio/ui/GaStudio";
import type { TicketGroup } from "@/stores/filtersStore";

export type CatalogOffer = {
  id?: string | number;
  name?: string | null;
  accessCode?: string | null;
  unlocked?: boolean;
  isHidden?: boolean | null;
  isConnectedOffer?: boolean | null;
  isDefaultOffer?: boolean;
  isSoldOut?: boolean | null;
  freeOffer?: boolean;
  description?: string | null;
};

export type TicketGroupInventory = {
  scheduled: boolean;
  soldOut: boolean;
  scheduledTime: string | null;
  groups: TicketGroup[];
};

export function isOfferHidden(offer?: CatalogOffer | null) {
  return offer?.isHidden === true;
}

export function isConnectedCatalogOffer(offer?: CatalogOffer | null) {
  return offer?.isConnectedOffer === true;
}

export function isOfferLocked(group: { offer?: CatalogOffer | null }) {
  return Boolean(group.offer?.accessCode?.trim() && !group.offer?.unlocked);
}

/** How many seats or GA tickets this group can sell right now. */
export function sellableCount(g: TicketGroup) {
  const fromSeats = Array.isArray(g.seatIds) ? g.seatIds.length : 0;
  const fromAvail = Number(g.availableCount || 0);
  const fromContiguous = Number(g.maxContiguous || 0);
  return Math.max(fromSeats, fromAvail, fromContiguous);
}

export function normalizeGlobalTicketLimit(value: unknown) {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Drop hidden and connected-catalog offers from ticket-group payloads. */
export function filterCatalogGroups(groups: TicketGroup[]) {
  return groups.filter((g) => !isOfferHidden(g.offer) && !isConnectedCatalogOffer(g.offer));
}

export function parseTicketGroupInventory(data: unknown): TicketGroupInventory {
  const d = data as
    | {
        soldout?: boolean;
        isScheduled?: boolean;
        scheduledTime?: string | null;
        ticketGroups?: TicketGroup[];
      }
    | null
    | undefined;
  const scheduled = Boolean(d?.isScheduled);
  const soldOut = Boolean(d?.soldout) && !scheduled;
  const groups = (scheduled || soldOut ? [] : (d?.ticketGroups ?? [])) as TicketGroup[];
  return {
    scheduled,
    soldOut,
    scheduledTime: d?.scheduledTime ?? null,
    groups: filterCatalogGroups(groups),
  };
}

/**
 * Fan purchase sold-out (legacy `get-ticket-groups`): the API sets `soldout: false`
 * when resale listings are attached, even if the event record is still `soldOut`.
 */
export function isFanInventorySoldOut(data: unknown): boolean {
  return parseTicketGroupInventory(data).soldOut;
}

function unitPrice(g: TicketGroup) {
  const raw = Number(g.price);
  if (g.offer?.freeOffer) return 0;
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

/**
 * GA tier cards from ticket groups (legacy groupsToGaTiers). Hidden offers stay
 * out; access-coded offers show as locked when includeLocked is true.
 */
export function groupsToGaTiers(
  groups: TicketGroup[],
  {
    globalMax,
    includeLocked = false,
  }: { globalMax?: number | null; includeLocked?: boolean } = {},
): GaTier[] {
  const seen = new Set<string>();
  const limit = globalMax ?? 8;

  return filterCatalogGroups(groups)
    .filter((g) => includeLocked || !g.offer?.accessCode?.trim())
    .filter((g) => {
      const key = `${g.id ?? g.ticketGroupUUID}-${g.offer?.id ?? "default"}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((g) => {
      const available = Number(g.availableCount || 0);
      const soldout = available <= 0 || g.offer?.isSoldOut === true;
      const coded = Boolean(g.offer?.accessCode?.trim());
      const state: GaTier["state"] = soldout ? "soldout" : coded ? "locked" : "live";
      const price = unitPrice(g);
      const name = g.offer?.name?.trim() || String(g.sectionName || "Standard admission");
      return {
        id: String(g.offer?.id ?? g.id ?? g.ticketGroupUUID ?? name),
        name,
        sub: g.offer?.description?.trim() || undefined,
        price,
        state,
        code: coded ? String(g.offer?.accessCode ?? "").trim() || undefined : undefined,
        note: `Up to ${limit} per order`,
        group: g,
      } satisfies GaTier;
    })
    .sort((a, b) => a.price - b.price);
}

/** Offers that should contribute to seated chips, listings, and GA areas. */
export function isVisibleCatalogGroup(g: TicketGroup, { includeLocked = false } = {}) {
  if (isOfferHidden(g.offer) || isConnectedCatalogOffer(g.offer)) return false;
  if (!includeLocked && isOfferLocked(g)) return false;
  return true;
}