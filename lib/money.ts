/* dollars as the pages show them. It lives here (not in the checkout module) so a page that only formats a price does not pull in Stripe.js, which that module loads on import. */
export const money = (n: number) => "$" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Per-unit list price from a display total (storefront flex packs, checkout voucher line). */
export function perUnitAmount(total: number, units: number): number {
  if (units <= 0) return 0;
  return Math.round((total / units) * 100) / 100;
}

export function moneyPerUnit(total: number, units: number): string {
  return money(perUnitAmount(total, units));
}

/** Listing cards and map pins (same dollars format as the dock). */
export const listingPrice = (n: number) => money(n);
