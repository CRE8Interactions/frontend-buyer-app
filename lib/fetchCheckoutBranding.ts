import {
  getAccessPassTemplate,
  getEventByShortCode,
  getFlexPack,
  getOrganizationStorefront,
  getPackage,
} from "@/lib/api";
import {
  cacheEventBranding,
  cacheOrgBranding,
  cachedBrandingForCheckout,
  checkoutOrgSlugFromSession,
  eventRouteFromCheckoutCart,
  getCachedOrgBrandingByUuid,
  type BrandingOrgInput,
  type CachedBranding,
  type CheckoutCartBrandingSource,
} from "@/lib/orgBrandingCache";
import { checkoutOrgPrimaryColor } from "@/lib/checkoutBranding";

function cartHasInlineBranding(cart?: CheckoutCartBrandingSource | null) {
  const org =
    cart?.event?.organization ??
    cart?.flex_pack?.organization ??
    cart?.package?.organization ??
    cart?.access_pass_template?.organization;
  return Boolean(checkoutOrgPrimaryColor(org));
}

function productOrganization(
  data: unknown,
): BrandingOrgInput | null | undefined {
  if (!data || typeof data !== "object") return undefined;
  const row = Array.isArray(data)
    ? data[0]
    : "flexPack" in data
      ? (data as { flexPack?: { organization?: BrandingOrgInput } }).flexPack
      : data;
  return (row as { organization?: BrandingOrgInput } | undefined)?.organization;
}

async function brandingFromProductFetch(
  fetcher: (uuid: string) => Promise<{ data: unknown }>,
  uuid: string,
): Promise<CachedBranding | null> {
  try {
    const res = await fetcher(uuid);
    const org = productOrganization(res.data);
    if (org && checkoutOrgPrimaryColor(org)) {
      return cacheOrgBranding(org);
    }
  } catch {
    /* fall through */
  }
  return null;
}

async function brandingFromStorefrontSlug(
  slug: string,
): Promise<CachedBranding | null> {
  try {
    const res = await getOrganizationStorefront(slug);
    const org = (res.data as { organization?: BrandingOrgInput } | undefined)
      ?.organization;
    if (org && checkoutOrgPrimaryColor(org)) {
      return cacheOrgBranding(org);
    }
  } catch {
    /* fall through */
  }
  return null;
}

function storefrontSlugsForCart(
  cart: CheckoutCartBrandingSource,
): string[] {
  const slugs = new Set<string>();
  const cartOrg =
    cart.event?.organization ??
    cart.flex_pack?.organization ??
    cart.package?.organization ??
    cart.access_pass_template?.organization;
  if (cartOrg?.slug) slugs.add(String(cartOrg.slug).toLowerCase());
  const remembered = checkoutOrgSlugFromSession();
  if (remembered) slugs.add(remembered);
  return [...slugs];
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

  const flexUuid = (cart.flex_pack as { uuid?: string } | null | undefined)?.uuid;
  if (flexUuid) {
    const hit = await brandingFromProductFetch(getFlexPack, flexUuid);
    if (hit) return hit;
  }

  const packageUuid = (cart.package as { uuid?: string } | null | undefined)
    ?.uuid;
  if (packageUuid) {
    const hit = await brandingFromProductFetch(getPackage, packageUuid);
    if (hit) return hit;
  }

  const passUuid = (
    cart.access_pass_template as { uuid?: string } | null | undefined
  )?.uuid;
  if (passUuid) {
    const hit = await brandingFromProductFetch(getAccessPassTemplate, passUuid);
    if (hit) return hit;
  }

  for (const slug of storefrontSlugsForCart(cart)) {
    const hit = await brandingFromStorefrontSlug(slug);
    if (hit) return hit;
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