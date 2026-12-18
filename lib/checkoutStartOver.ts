import { eventPurchasePath } from "@/lib/helpers";
import {
  cachedBrandingForCheckout,
  checkoutEventRouteFromSession,
  eventRouteFromCheckoutCart,
  type CheckoutCartBrandingSource,
} from "@/lib/orgBrandingCache";

type StartOverEvent = NonNullable<CheckoutCartBrandingSource["event"]> & {
  name?: string;
  seatmap?: { ga_only?: boolean };
  isGeneralAdmissionOnly?: boolean;
  generalAdmissionOnly?: boolean;
  venue?: ({ isGeneralAdmissionOnly?: boolean } & Record<string, unknown>);
  organization?: ({ slug?: string } & Record<string, unknown>) | null;
};

/** Cart-like payloads from checkout (API shapes are wider than branding-only types). */
export type CheckoutStartOverCart = CheckoutCartBrandingSource & {
  package?: { organization?: { slug?: string } | null; [key: string]: unknown } | null;
  flex_pack?: { organization?: { slug?: string } | null; [key: string]: unknown } | null;
  access_pass_template?: {
    organization?: ({ slug?: string } & Record<string, unknown>) | null;
    [key: string]: unknown;
  } | null;
  event?: StartOverEvent | null;
};

function organizationStorefrontSlug(cart?: CheckoutStartOverCart | null) {
  const cached = cachedBrandingForCheckout(cart);
  if (cached?.slug) return cached.slug;
  return (
    cart?.event?.organization?.slug ||
    (cart?.package?.organization as { slug?: string } | undefined)?.slug ||
    (cart?.flex_pack?.organization as { slug?: string } | undefined)?.slug ||
    (
      cart?.access_pass_template?.organization as { slug?: string } | undefined
    )?.slug ||
    null
  );
}

/** Where expired checkout should send the shopper — event tickets first, then team schedule. */
export function checkoutStartOverPath(
  cart?: CheckoutStartOverCart | null,
): string {
  const route =
    eventRouteFromCheckoutCart(cart) ?? checkoutEventRouteFromSession();
  if (route) {
    const ev = cart?.event;
    return eventPurchasePath({
      seoUrl: route.slug,
      shortCode: route.code,
      seatmap: ev?.seatmap,
      isGeneralAdmissionOnly: ev?.isGeneralAdmissionOnly,
      generalAdmissionOnly: ev?.generalAdmissionOnly,
      venue: ev?.venue as { isGeneralAdmissionOnly?: boolean } | undefined,
    });
  }
  const orgSlug = organizationStorefrontSlug(cart);
  if (orgSlug) return `/${orgSlug}`;
  return "/browse";
}

export function checkoutStartOverLabel(
  cart?: CheckoutStartOverCart | null,
): string {
  const route =
    eventRouteFromCheckoutCart(cart) ?? checkoutEventRouteFromSession();
  return route ? "Choose tickets again" : "Start over";
}