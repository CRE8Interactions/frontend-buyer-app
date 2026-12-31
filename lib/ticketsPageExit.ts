export type TicketsPageExitInput = {
  /** Organisation / team storefront slug — not the event slug. */
  teamSlug?: string | null;
  venueSlug?: string | null;
};

export type ShopReturnFallbacks = TicketsPageExitInput;

const AUTH_OR_CHECKOUT =
  /^\/(login|signup|checkout)(\/|$)/;

const RESERVED_TOP_LEVEL = new Set([
  "browse",
  "checkout",
  "login",
  "signup",
  "venue",
  "wallet",
  "settings",
  "my-events",
  "my-tickets",
  "my-packages",
  "my-listings",
  "my-transfers",
  "e",
  "concept",
  "map-studio",
  "search",
  "group",
]);

const TEAM_PRODUCT_SEGMENTS =
  /^(flex-pack|package|access-pass|fundraisers)(\/|$)/;

export const SHOP_RETURN_STORAGE_KEY = "bt:shopReturn";

function normalizeShopPathname(pathname: string): string {
  const base = pathname.split("?")[0] || "/";
  return base.endsWith("/") ? base : `${base}/`;
}

/** Seat-picking surfaces: back should not treat these as where the shopper came from. */
export function isTicketsPurchasePath(pathname: string): boolean {
  return (
    /^\/e\/[^/]+\/[^/]+\/tickets\/?$/i.test(pathname) ||
    pathname.startsWith("/map-studio/") ||
    pathname === "/map-studio"
  );
}

function teamProductExit(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  if (RESERVED_TOP_LEVEL.has(parts[0])) return null;
  if (!TEAM_PRODUCT_SEGMENTS.test(parts.slice(1).join("/"))) return null;
  return normalizeShopPathname(pathname);
}

function venueProductExit(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length < 3 || parts[0] !== "venue") return null;
  if (parts[2] !== "flex-pack") return null;
  return normalizeShopPathname(pathname);
}

/**
 * Browse, search, venue, team storefront, or product subpage — safe shop-return targets.
 * Returns a normalized pathname (trailing slash); query is re-applied from storage separately.
 */
export function shopExitFromPathname(pathname: string): string | null {
  if (AUTH_OR_CHECKOUT.test(pathname)) return null;
  if (isTicketsPurchasePath(pathname)) return null;
  if (pathname === "/browse" || pathname.startsWith("/browse/")) return "/browse/";
  if (pathname === "/search" || pathname.startsWith("/search/")) return "/search/";
  const venueRoot = pathname.match(/^\/venue\/([^/]+)\/?$/);
  if (venueRoot) return `/venue/${venueRoot[1]}/`;
  const venueProduct = venueProductExit(pathname);
  if (venueProduct) return venueProduct;
  const teamProduct = teamProductExit(pathname);
  if (teamProduct) return teamProduct;
  const team = pathname.match(/^\/([^/]+)\/?$/);
  if (team && !RESERVED_TOP_LEVEL.has(team[1])) return `/${team[1]}/`;
  return null;
}

/** Remember the last in-app page before the shopper opened tickets (client navigations skip referrer). */
export function rememberShopReturnPath(pathWithSearch: string) {
  if (typeof sessionStorage === "undefined") return;
  try {
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://block.test";
    const u = new URL(pathWithSearch, base);
    if (shopExitFromPathname(u.pathname)) {
      sessionStorage.setItem(SHOP_RETURN_STORAGE_KEY, u.pathname + u.search);
    }
  } catch {
    /* ignore */
  }
}

function shopExitFromReferrer(): string | null {
  if (typeof window === "undefined" || !document.referrer) return null;
  try {
    const ref = new URL(document.referrer);
    if (ref.origin !== window.location.origin) return null;
    const fromRef = shopExitFromPathname(ref.pathname);
    if (!fromRef) return null;
    return ref.search ? `${fromRef}${ref.search}` : fromRef;
  } catch {
    return null;
  }
}

export function shopExitFromStoredReturn(): string | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const stored = sessionStorage.getItem(SHOP_RETURN_STORAGE_KEY);
    if (!stored) return null;
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://block.test";
    const u = new URL(stored, base);
    const exit = shopExitFromPathname(u.pathname);
    if (!exit) return null;
    return u.search ? `${exit}${u.search}` : exit;
  } catch {
    return null;
  }
}

/**
 * Shared resolver for leaving shopping (tickets Back, checkout cancel / expired).
 * Prefer sessionStorage (`bt:shopReturn`) — document.referrer is often stale after client-side navigations.
 */
export function shopReturnExitPath(fallbacks?: ShopReturnFallbacks): string {
  const fromStored = shopExitFromStoredReturn();
  if (fromStored) return fromStored;

  const fromRef = shopExitFromReferrer();
  if (fromRef) return fromRef;

  const team = fallbacks?.teamSlug?.trim();
  if (team) return `/${team}/`;
  const venue = fallbacks?.venueSlug?.trim();
  if (venue) return `/venue/${venue}/`;
  return "/browse/";
}

/** Where the tickets page back control should go: team, venue, or browse — never login/sign-up. */
export function ticketsPageExitPath(input: TicketsPageExitInput): string {
  return shopReturnExitPath(input);
}

/** Button label when checkout/tickets sends the shopper to a shop-return path (not event re-pick). */
export function shopReturnStartOverLabel(path: string): string {
  const base = path.split("?")[0] || "/";
  if (base === "/browse" || base === "/browse/") return "Back to browse";
  if (base === "/search" || base.startsWith("/search/")) return "Back to search";
  if (/^\/venue\/[^/]+\/?$/.test(base)) return "Back to venue";
  if (/\/flex-pack\//.test(base)) {
    return "Back to vouchers";
  }
  if (/\/access-pass\//.test(base)) return "Back to access pass";
  if (/\/package\//.test(base)) return "Start over";
  if (/^\/[^/]+\/?$/.test(base) && !RESERVED_TOP_LEVEL.has(base.split("/").filter(Boolean)[0] ?? "")) {
    return "Back to team";
  }
  return "Start over";
}