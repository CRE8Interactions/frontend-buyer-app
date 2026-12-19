/** When checkout shows the promo field — matches main CheckoutPaymentForm. */

type PromoCartLike = {
  tickets?: unknown[] | null;
  package?: unknown | null;
  flex_pack?: unknown | null;
  access_pass_template?: unknown | null;
  addons?: unknown[] | null;
  addon_total?: number | null;
} | null | undefined;

export function addonCustomerTotal(cart: PromoCartLike): number {
  if (!cart) return 0;
  const explicit = Number(cart.addon_total);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const addons = cart.addons;
  if (!Array.isArray(addons) || !addons.length) return 0;
  return addons.reduce((sum: number, row) => {
    const amount = Number((row as { total?: number; price?: number })?.total ??
      (row as { price?: number })?.price ??
      0);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

export function isAddonOnlyCheckout(cart: PromoCartLike): boolean {
  return (
    !cart?.tickets?.length &&
    !cart?.package &&
    !cart?.flex_pack &&
    !cart?.access_pass_template &&
    addonCustomerTotal(cart) > 0
  );
}

export function showCheckoutPromoCode(cart: PromoCartLike): boolean {
  if (!cart) return false;
  return (
    !cart.flex_pack &&
    !cart.package &&
    !cart.access_pass_template &&
    !isAddonOnlyCheckout(cart)
  );
}

export function promoSummaryLabel(name?: string): string {
  const text = String(name ?? "").trim();
  return text || "Promo";
}