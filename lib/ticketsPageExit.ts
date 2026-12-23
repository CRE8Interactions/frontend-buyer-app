export type TicketsPageExitInput = {
  teamSlug?: string | null;
  venueSlug?: string | null;
};

const AUTH_OR_CHECKOUT =
  /^\/(login|signup|checkout)(\/|$)/;

/**
 * Where the tickets page back control should go: team, venue, or browse — never login/sign-up.
 * Prefers a same-origin referrer when it is already browse, a team storefront, or a venue profile.
 */
export function ticketsPageExitPath(input: TicketsPageExitInput): string {
  if (typeof window !== "undefined" && document.referrer) {
    try {
      const ref = new URL(document.referrer);
      if (ref.origin === window.location.origin) {
        const path = ref.pathname;
        if (!AUTH_OR_CHECKOUT.test(path)) {
          if (path === "/browse" || path.startsWith("/browse/")) return "/browse/";
          const venue = path.match(/^\/venue\/([^/]+)\/?$/);
          if (venue) return `/venue/${venue[1]}/`;
          const team = path.match(/^\/([^/]+)\/?$/);
          const reserved = new Set([
            "browse",
            "checkout",
            "login",
            "signup",
            "venue",
            "wallet",
            "settings",
            "my-events",
            "my-tickets",
            "e",
            "concept",
            "map-studio",
          ]);
          if (team && !reserved.has(team[1])) return `/${team[1]}/`;
        }
      }
    } catch {
      /* ignore bad referrer */
    }
  }
  const team = input.teamSlug?.trim();
  if (team) return `/${team}/`;
  const venue = input.venueSlug?.trim();
  if (venue) return `/venue/${venue}/`;
  return "/browse/";
}