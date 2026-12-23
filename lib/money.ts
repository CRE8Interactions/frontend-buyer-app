/* dollars as the pages show them. It lives here (not in the checkout module) so a page that only formats a price does not pull in Stripe.js, which that module loads on import. */
export const money = (n: number) => "$" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Listing cards and map pins (same dollars format as the dock). */
export const listingPrice = (n: number) => money(n);
