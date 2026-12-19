import { imageUrl, type ApiImage } from "@/lib/helpers";

export type CachedBranding = {
  slug: string | null;
  uuid?: string | null;
  name: string | null;
  primaryColor: string;
  logoSrc: string | null;
};

export type BrandingOrgInput = {
  name?: string;
  slug?: string;
  uuid?: string;
  image?: ApiImage;
  branding?: { primaryColor?: string; logo?: ApiImage } | null;
  primaryColor?: string;
  brandColor?: string;
  accentColor?: string;
};

const LAST_KEY = "bt_org_branding_last";
const EVENTS_MAP_KEY = "bt_org_branding_events";
export const CHECKOUT_EVENT_ROUTE_KEY = "bt_last_checkout_event";

const slugKey = (slug: string) =>
  `bt_org_branding:${String(slug).toLowerCase()}`;
const uuidKey = (uuid: string) =>
  `bt_org_branding_uuid:${String(uuid).toLowerCase()}`;

type EventMap = Record<string, CachedBranding>;

function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // private mode / quota — ignore
  }
}

function readJson<T>(key: string): T | null {
  const raw = readRaw(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  writeRaw(key, JSON.stringify(value));
}

function eventMapKey(eventSlug: string, shortcode: string) {
  return `${String(eventSlug).toLowerCase()}/${String(shortcode).toLowerCase()}`;
}

function pickHex(hex?: string | null): string | undefined {
  if (hex && /^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return undefined;
}

function primaryColorFromOrg(organization: BrandingOrgInput) {
  return (
    pickHex(organization.branding?.primaryColor) ??
    pickHex(organization.primaryColor) ??
    pickHex(organization.brandColor) ??
    pickHex(organization.accentColor)
  );
}

function brandingPayload(
  organization?: BrandingOrgInput | null,
): CachedBranding | null {
  if (!organization) return null;
  const logoSrc =
    imageUrl(organization.branding?.logo ?? organization.image, "") || null;
  const hex = primaryColorFromOrg(organization);
  if (!hex && !logoSrc) return null;
  return {
    slug: organization.slug || null,
    uuid: organization.uuid || null,
    name: organization.name || null,
    primaryColor: hex || "#1f419c",
    logoSrc,
  };
}

function rememberEvent(
  event:
    | {
        seoUrl?: string;
        slug?: string;
        shortCode?: string;
        shortcode?: string;
      }
    | null
    | undefined,
  payload: CachedBranding | null,
) {
  if (!payload?.primaryColor) return;
  const eventSlug = event?.seoUrl || event?.slug;
  const code = event?.shortCode || event?.shortcode;
  if (!eventSlug || !code) return;
  const map = readJson<EventMap>(EVENTS_MAP_KEY) || {};
  map[eventMapKey(eventSlug, code)] = payload;
  writeJson(EVENTS_MAP_KEY, map);
}

export function rememberCheckoutEventRoute(slug: string, code: string) {
  if (!slug || !code) return;
  writeJson(CHECKOUT_EVENT_ROUTE_KEY, {
    slug: String(slug),
    code: String(code),
  });
}

export function checkoutEventRouteFromSession(): {
  slug: string;
  code: string;
} | null {
  const stored = readJson<{ slug?: string; code?: string }>(
    CHECKOUT_EVENT_ROUTE_KEY,
  );
  if (!stored?.slug || !stored?.code) return null;
  return { slug: stored.slug, code: stored.code };
}

export function cacheOrgBranding(organization?: BrandingOrgInput | null) {
  const payload = brandingPayload(organization);
  if (!payload) return null;
  writeJson(LAST_KEY, payload);
  if (payload.slug) writeJson(slugKey(payload.slug), payload);
  if (payload.uuid) writeJson(uuidKey(payload.uuid), payload);
  return payload;
}

export function cacheEventBranding(
  event:
    | {
        seoUrl?: string;
        slug?: string;
        shortCode?: string;
        shortcode?: string;
      }
    | null
    | undefined,
  organization?: BrandingOrgInput | null,
) {
  const payload = cacheOrgBranding(organization);
  rememberEvent(event, payload);
  return payload;
}

export function getCachedBrandingForPath(pathname = ""): CachedBranding | null {
  const match = pathname.match(/^\/e\/([^/]+)\/([^/]+)/);
  if (!match) return null;
  const map = readJson<EventMap>(EVENTS_MAP_KEY) || {};
  return map[eventMapKey(match[1], match[2])] || null;
}

export function getCachedOrgBranding(slug?: string | null) {
  if (slug) {
    const keyed = readJson<CachedBranding>(slugKey(slug));
    if (keyed?.primaryColor) return keyed;
  }
  return readJson<CachedBranding>(LAST_KEY);
}

export function getCachedOrgBrandingByUuid(uuid?: string | null) {
  if (!uuid) return null;
  const keyed = readJson<CachedBranding>(uuidKey(uuid));
  return keyed?.primaryColor ? keyed : null;
}

export type CheckoutCartBrandingSource = {
  organizationUUID?: string;
  event?: {
    seoUrl?: string;
    slug?: string;
    shortCode?: string;
    shortcode?: string;
    organization?: BrandingOrgInput | null;
  } | null;
};

export function eventRouteFromCheckoutCart(
  cart?: CheckoutCartBrandingSource | null,
) {
  const event = cart?.event;
  const slug = event?.seoUrl || event?.slug;
  const code = event?.shortCode || event?.shortcode;
  if (slug && code) return { slug: String(slug), code: String(code) };
  return checkoutEventRouteFromSession();
}

/** Session branding from tickets/org pages — cart payloads often omit it. */
export function cachedBrandingForCheckout(
  cart?: CheckoutCartBrandingSource | null,
): CachedBranding | null {
  if (typeof window === "undefined") return null;

  const route = eventRouteFromCheckoutCart(cart);
  if (route) {
    const map = readJson<EventMap>(EVENTS_MAP_KEY) || {};
    const fromEvent = map[eventMapKey(route.slug, route.code)];
    if (fromEvent?.primaryColor) return fromEvent;
    const fromPath = getCachedBrandingForPath(
      `/e/${route.slug}/${route.code}`,
    );
    if (fromPath?.primaryColor) return fromPath;
  }

  const cartOrg = cart?.event?.organization;
  if (cartOrg?.slug) {
    const bySlug = getCachedOrgBranding(cartOrg.slug);
    if (bySlug?.primaryColor) return bySlug;
  }

  const uuid =
    cart?.organizationUUID || cart?.event?.organization?.uuid || null;
  const byUuid = getCachedOrgBrandingByUuid(uuid);
  if (byUuid) return byUuid;

  return getCachedOrgBranding(null);
}