/** A listing whose offer still needs a code stays out of the list and the chips. */
export function listingStillNeedsAccessCode(
  listing: {
    zone?: string;
    offerName?: string;
    cartGroup?: Record<string, unknown> | null;
  },
  unlockedZones: string[] = [],
) {
  const zone = listing.zone?.trim() || listing.offerName?.trim() || "";
  if (zone && unlockedZones.includes(zone)) return false;
  const offer = listing.cartGroup?.offer as
    | { accessCode?: string | null; unlocked?: boolean; name?: string }
    | undefined;
  if (offer?.unlocked) return false;
  const name = offer?.name?.trim();
  if (name && unlockedZones.includes(name)) return false;
  return Boolean(String(offer?.accessCode || "").trim());
}