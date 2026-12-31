import { isEventSoldOut, isNotYetOnSale, onSaleBadgeLabel, type SoldOutSource } from "@/lib/eventSoldOut";

export type ResaleSource = {
  enableResale?: boolean | null;
  organization?: { enableResale?: boolean | null } | null;
};

/** Event- or org-level resale marketplace (sold-out primary inventory can still be hero-worthy). */
export function isStorefrontResaleEnabled(ev: ResaleSource | null | undefined) {
  if (!ev) return false;
  return ev.enableResale === true || ev.organization?.enableResale === true;
}

export type HeroSlideSource = SoldOutSource & ResaleSource & { soldOut?: boolean };

/** Hero carousels: on-sale primary inventory only, unless resale is open when sold out. */
export function isHeroSlideEligible(ev: HeroSlideSource | null | undefined) {
  if (!ev) return false;
  if (isNotYetOnSale(ev) || onSaleBadgeLabel(ev)) return false;
  const soldOut = Boolean(ev.soldOut) || isEventSoldOut(ev);
  if (soldOut && !isStorefrontResaleEnabled(ev)) return false;
  return true;
}

/** Mapped schedule/browse rows without full event payloads. */
export function isHeroSlideEligibleRow(row: {
  soldOut?: boolean;
  status?: string;
  onSaleLabel?: string;
  resaleEnabled?: boolean;
}) {
  const soldOut = Boolean(row.soldOut) || row.status === "Sold out";
  if (soldOut && !row.resaleEnabled) return false;
  if (!soldOut && (row.status === "Presale" || Boolean(row.onSaleLabel))) return false;
  return true;
}