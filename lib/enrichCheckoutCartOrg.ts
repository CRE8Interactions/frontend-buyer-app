import {
  getAccessPassTemplate,
  getFlexPack,
  getPackage,
} from "@/lib/api";
import { checkoutOrgPrimaryColor } from "@/lib/checkoutBranding";
import { enrichCartFlexPackPricing } from "@/lib/flexPackCartPricing";
import { mergeCheckoutProductOrganization } from "@/lib/mergeCheckoutProductOrganization";

type ProductOrgCarrier = {
  uuid?: string;
  organization?: Record<string, unknown> | null;
};

type EnrichableCart = {
  flex_pack?: ProductOrgCarrier | null;
  package?: ProductOrgCarrier | null;
  access_pass_template?: ProductOrgCarrier | null;
};

function needsOrgBranding(org: Record<string, unknown> | null | undefined) {
  return !checkoutOrgPrimaryColor(
    org as Parameters<typeof checkoutOrgPrimaryColor>[0],
  );
}

async function enrichProductOrgOnCart<
  T extends EnrichableCart,
  K extends keyof EnrichableCart,
>(
  cart: T,
  key: K,
  fetchOne: (uuid: string) => Promise<{ data: unknown }>,
): Promise<T> {
  const product = cart[key] as ProductOrgCarrier | null | undefined;
  if (!product) return cart;
  const uuid = typeof product.uuid === "string" ? product.uuid : undefined;
  if (!uuid || !needsOrgBranding(product.organization)) return cart;

  try {
    const res = await fetchOne(uuid);
    const raw = res.data as
      | ProductOrgCarrier
      | ProductOrgCarrier[]
      | { flexPack?: ProductOrgCarrier }
      | null;
    const full = Array.isArray(raw)
      ? raw[0]
      : raw && typeof raw === "object" && "flexPack" in raw
        ? raw.flexPack
        : raw;
    const apiOrg = (full as ProductOrgCarrier | undefined)?.organization;
    if (!apiOrg) return cart;
    return {
      ...cart,
      [key]: {
        ...product,
        organization: mergeCheckoutProductOrganization(
          product.organization ?? undefined,
          apiOrg as Record<string, unknown>,
        ),
      },
    };
  } catch {
    return cart;
  }
}

/** Merge team branding (and flex pricing fields) onto checkout carts from product APIs. */
export async function enrichCheckoutCartOrg<T extends EnrichableCart>(
  cart: T,
): Promise<T> {
  let next = await enrichCartFlexPackPricing(cart);
  next = await enrichProductOrgOnCart(next, "flex_pack", getFlexPack);
  next = await enrichProductOrgOnCart(next, "package", getPackage);
  next = await enrichProductOrgOnCart(
    next,
    "access_pass_template",
    getAccessPassTemplate,
  );
  return next;
}