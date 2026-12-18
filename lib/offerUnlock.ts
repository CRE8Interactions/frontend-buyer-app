import { checkAccessCode } from "@/lib/api";
import { hasAccessCode } from "@/lib/offerCodeAccess";
import { omitHiddenSectionGroups } from "@/lib/hiddenSections";
import {
  createSeatLookupTables,
  createSectionLookupTable,
} from "@/lib/seatmapLookups";
import { offerIdFromAccessToken } from "@/lib/ticketingQuery";
import type { TicketGroup } from "@/stores/filtersStore";
import useSeatmapStore from "@/stores/seatmapStore";

/** Explicit yes from POST /tickets/unlock-style responses. */
function serverAccepted(body: unknown) {
  if (body === true) return true;
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  if (
    b.valid === true ||
    b.unlocked === true ||
    b.success === true ||
    b.data === true
  ) {
    return true;
  }
  const data = b.data;
  if (data === true) return true;
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    return d.valid === true || d.unlocked === true || d.success === true;
  }
  return false;
}

/**
 * Whether the shopper's code opens an access-coded offer.
 *
 * The backend is asked first so a code rotated after page load still resolves.
 * POST /tickets/checkAccessCode looks the code up on the offer, so it needs the
 * offer itself. When it gives no verdict, the code that came down with the
 * locked inventory decides, which keeps unlocking working on events the
 * endpoint doesn't cover.
 */
export async function verifyOfferAccessCode({
  offer,
  code,
  expected,
}: {
  offer?: { id?: string | number } | null;
  code: string;
  expected?: string;
}) {
  const typed = code.trim();
  if (!typed) return false;
  const localMatch =
    !!expected && typed.toUpperCase() === expected.trim().toUpperCase();
  if (localMatch) return true;
  if (offer?.id != null) {
    try {
      const res = await checkAccessCode({ offer, userInputCode: typed });
      if (serverAccepted(res?.data)) return true;
    } catch {
      // Inventory code already failed to match; no further fallback.
    }
  }
  return false;
}

/** After a code is accepted, mark access-coded rows for offers that have tokens (even when the API omits `unlocked`). */
export function applyAccessTokensToTicketGroups(
  groups: TicketGroup[],
  tokens: string[],
): TicketGroup[] {
  if (!tokens.length) return groups;
  const unlockedIds = new Set(
    tokens.map((t) => offerIdFromAccessToken(t)).filter(Boolean),
  );
  return groups.map((group) => {
    const id = group.offer?.id;
    if (id == null || !unlockedIds.has(String(id)) || !hasAccessCode(group.offer)) {
      return group;
    }
    if (group.offer?.unlocked) return group;
    return { ...group, offer: { ...group.offer, unlocked: true } };
  });
}

export function finalizeUnlockedInventory(
  groups: TicketGroup[],
  tokens: string[],
  openedOfferNames?: Iterable<string>,
): TicketGroup[] {
  let next = applyAccessTokensToTicketGroups(groups, tokens);
  if (openedOfferNames) {
    for (const name of openedOfferNames) {
      next = unlockOfferInTicketGroups(next, name);
    }
  }
  return next;
}

/** Mark every access-coded inventory row for this offer name as unlocked. */
export function unlockOfferInTicketGroups(
  groups: TicketGroup[],
  offerName: string,
): TicketGroup[] {
  const zone = offerName.trim();
  if (!zone) return groups;
  return groups.map((group) => {
    const name = group.offer?.name?.trim();
    if (name !== zone || !group.offer?.accessCode?.trim()) return group;
    return {
      ...group,
      offer: { ...group.offer, unlocked: true },
    };
  });
}

/** Rebuild map lookups after ticket-group inventory changes. */
export function seatmapLookupsFromTicketGroups(
  groups: TicketGroup[],
  selectedOfferIds: Array<string | number> = [],
) {
  const visible = omitHiddenSectionGroups(
    groups,
    useSeatmapStore.getState().data?.sections,
  );
  const { lookupTable, offersLookupTable } = createSeatLookupTables(
    visible,
    selectedOfferIds,
  );
  return {
    seatLookupTable: lookupTable,
    seatOffersLookupTable: offersLookupTable,
    sectionLookupTable: createSectionLookupTable(visible),
  };
}
