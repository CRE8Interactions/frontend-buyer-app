export type TicketsPageExitInput = {
  /** Organisation / team storefront slug — not the event slug. */
  teamSlug?: string | null;
  venueSlug?: string | null;
};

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

export const SHOP_RETURN_STORAGE_KEY = "bt:shopReturn";

/** Seat-picking surfaces: back should not treat these as where the shopper came from. */
export function isTicketsPurchasePath(pathname: string): boolean {
  return (
    /^\/e\/[^/]+\/[^/]+\/tickets\/?$/i.test(pathname) ||
    pathname.startsWith("/map-studio/") ||
    pathname === "/map-studio"
  );
}

/** Browse, venue profile, or team storefront — safe targets for the tickets page back control. */
export function shopExitFromPathname(pathname: string): string | null {
  if (AUTH_OR_CHECKOUT.test(pathname)) return null;
  if (isTicketsPurchasePath(pathname)) return null;
  if (pathname === "/browse" || pathname.startsWith("/browse/")) return "/browse/";
  const venue = pathname.match(/^\/venue\/([^/]+)\/?$/);
  if (venue) return `/venue/${venue[1]}/`;
  const team = pathname.match(/^\/([^/]+)\/?$/);
  if (team && !RESERVED_TOP_LEVEL.has(team[1])) return `/${team[1]}/`;
  if (pathname.startsWith("/search")) return "/browse/";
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

function shopExitFromStoredReturn(): string | null {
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
 * Where the tickets page back control should go: team, venue, or browse — never login/sign-up.
 * Prefers a same-origin referrer when it is already browse, a team storefront, or a venue profile.
 */
export function ticketsPageExitPath(input: TicketsPageExitInput): string {
  if (typeof window !== "undefined" && document.referrer) {
    try {
      const ref = new URL(document.referrer);
      if (ref.origin === window.location.origin) {
        const fromRef = shopExitFromPathname(ref.pathname);
        if (fromRef) return fromRef;
      }
    } catch {
      /* ignore bad referrer */
    }
  }
  const fromStored = shopExitFromStoredReturn();
  if (fromStored) return fromStored;
  const team = input.teamSlug?.trim();
  if (team) return `/${team}/`;
  const venue = input.venueSlug?.trim();
  if (venue) return `/venue/${venue}/`;
  return "/browse/";
}