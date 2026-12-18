import { getEventByShortCode } from "@/lib/api";
import {
  cacheEventBranding,
  cachedBrandingForCheckout,
  eventRouteFromCheckoutCart,
  getCachedOrgBrandingByUuid,
  type BrandingOrgInput,
  type CachedBranding,
  type CheckoutCartBrandingSource,
} from "@/lib/orgBrandingCache";
import { checkoutOrgPrimaryColor } from "@/lib/checkoutBranding";

function cartHasInlineBranding(cart?: CheckoutCartBrandingSource | null) {
  const org = cart?.event?.organization;
  return Boolean(checkoutOrgPrimaryColor(org));
}

/** Resolve team chrome when myCart omits event.organization.branding. */
export async function resolveCheckoutBranding(
  cart?: CheckoutCartBrandingSource | null,
): Promise<CachedBranding | null> {
  if (!cart || cartHasInlineBranding(cart)) return null;

  const sessionHit = cachedBrandingForCheckout(cart);
  if (sessionHit?.primaryColor) return sessionHit;

  if (cart.organizationUUID) {
    const byUuid = getCachedOrgBrandingByUuid(cart.organizationUUID);
    if (byUuid?.primaryColor) return byUuid;
  }

  const route = eventRouteFromCheckoutCart(cart);
  if (!route) return null;

  try {
    const res = await getEventByShortCode(route.code, route.slug, "0");
    const event = (
      res.data as { event?: Record<string, unknown> } | undefined
    )?.event;
    const org = event?.organization as BrandingOrgInput | undefined;
    if (!event || !org) return null;
    return cacheEventBranding(
      {
        seoUrl: (event.seoUrl as string | undefined) || route.slug,
        shortCode: (event.shortCode as string | undefined) || route.code,
      },
      org,
    );
  } catch {
    return null;
  }
}