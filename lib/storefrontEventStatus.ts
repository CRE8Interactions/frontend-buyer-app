import type { Status } from "@/app/[slug]/teams";
import { isEventSoldOut, isNotYetOnSale, onSaleBadgeLabel, type SoldOutSource } from "@/lib/eventSoldOut";

/** Label for the schedule row's primary status chip (`published` ≠ on sale; use `generalOnsale`). */
export function storefrontEventStatusLabel(ev: SoldOutSource): Status {
  if (isEventSoldOut(ev)) return "Sold out";
  if (isNotYetOnSale(ev)) return "Presale";
  const key = (ev.status || "").replace(/[\s_]+/g, "_").toLowerCase();
  if (key === "few_left") return "Few left";
  return "On sale";
}

/** Sold-out chips stay readable but still (no glowing dot ring). */
export const STOREFRONT_SOLD_OUT_STATUS_CLASS =
  "[&_[data-slot=status-dot]]:shadow-none" as const;

export function mapStorefrontEventAvailability(ev: SoldOutSource) {
  return {
    status: storefrontEventStatusLabel(ev),
    soldOut: isEventSoldOut(ev),
    onSaleLabel: onSaleBadgeLabel(ev),
  };
}