import { getAllVenues, getEvents, getOrganizationStorefront, getOrganizationsOnSale, getVenues } from "@/lib/api";
import { isHeroSlideEligible } from "@/lib/heroFeatured";
import { withGaInventorySoldOut } from "@/lib/eventSoldOut";
import { mapStorefrontEventAvailability } from "@/lib/storefrontEventStatus";
import { eventPurchasePath, formatEventWhen, imageUrl } from "@/lib/helpers";
import type { Status } from "./data";
import { TEAMS } from "../[slug]/teams";
import { categoryFor } from "./category";
import PHOTOS from "@/lib/venue-photos.json";
import { VENUES as KNOWN, NMSU_LOGO, isNmsu, type Ev, type Org } from "./data";

/* Browse reads the same on-sale endpoints the rest of the app uses, then reshapes them into the rows and tiles the page draws.
   The API has no category on an event, so the category is read from the names. From-prices are not loaded here (no per-event offers calls). */

type Img = Parameters<typeof imageUrl>[0];
type ApiEvent = {
  id: number; uuid: string; name: string; start: string; soldOut?: boolean; soldout?: boolean; status?: string | null;
  generalOnsale?: string | null; hideGeneralOnsale?: boolean | null; scheduled?: boolean | null; scheduledTime?: string | null;
  enableResale?: boolean | null;
  slug?: string | null; seoUrl?: string; shortCode?: string;
  image?: Img; seatmap?: { ga_only?: boolean };
  organization?: { name?: string; enableResale?: boolean | null };
  /** the backend's own kind of event: { name: "sports" } or a show, with the sport under sub_categories ([{ name: "hockey" }]) */
  category?: { name?: string } | null; sub_categories?: { name?: string }[] | null;
  venue?: { name?: string; timezone?: string; address?: { city?: string; state?: string }[] };
};
type ApiOrg = { name: string; slug: string; image?: Img; branding?: { primaryColor?: string }; upcomingEventsCount?: number };
type ApiVenue = { name: string; slug: string; allEvents?: unknown[]; image?: Img | Img[] };

export type Featured = {
  a: string; b: string; tag: string; head: string; sub: string; title: string; m: number; d: number; time: string; venue: string; price: number; img: string; href: string;
};
export type BrowseData = { events: Ev[]; orgs: Org[]; featured: Featured[] };

const toList = <T,>(res: { data?: unknown }): T[] => {
  const d = res.data as T[] | { data?: T[] } | undefined;
  return Array.isArray(d) ? d : d?.data ?? [];
};

/* the dominant colour of a picture, from the app's own /api/dominant-color endpoint (the image host sends no CORS headers, so the browser cannot read the pixels itself),
   lightened the same way the team accents are so the glow reads on the dark card. Undefined when it cannot be read (the tile keeps its default tint). */
const accentFrom = async (url: string): Promise<string | undefined> => {
  try {
    const res = await fetch(`/api/dominant-color/?src=${encodeURIComponent(url)}`);
    if (!res.ok) return undefined;
    const { color } = (await res.json()) as { color?: string };
    return color ? `color-mix(in srgb, ${color} 72%, white)` : undefined;
  } catch {
    return undefined;
  }
};

const GRADIENTS: [string, string][] = [["var(--green)", "var(--seat)"], ["var(--h-purple)", "var(--seat)"], ["var(--seat)", "var(--h-purple)"], ["var(--h-warning)", "var(--green)"], ["var(--h-purple)", "var(--h-warning)"]];

/* departed clients: never listed, whatever the API still holds */
const GONE = /ogden|raptors|lindquist/i;

/** `onUpdate` is called again with the same data once each venue's picture colour is known: the page draws as soon as the lists arrive and the tints fade in after,
 *  instead of every tile waiting for the slowest colour lookup. */
export async function loadBrowse(onUpdate?: (d: BrowseData) => void): Promise<BrowseData> {
  const [evRes, orgRes, venRes, allVenRes] = await Promise.all([getEvents(), getOrganizationsOnSale(), getVenues(), getAllVenues().catch(() => ({ data: [] }))]);
  /* /events/on-sale lists only a handful; each team's storefront lists every scheduled game, so browse reads those too and drops repeats */
  const orgs = toList<ApiOrg>(orgRes).filter((o) => !GONE.test(`${o.name} ${o.slug}`));
  const stores = await Promise.all(
    orgs.map((o) =>
      getOrganizationStorefront(o.slug)
        .then((r) => {
          const payload = r.data as { events?: unknown; organization?: { enableResale?: boolean | null } } | { data?: { events?: unknown; organization?: { enableResale?: boolean | null } } };
          const body = payload && typeof payload === "object" && "data" in payload && payload.data ? payload.data : payload;
          const orgResale = (body as { organization?: { enableResale?: boolean | null } })?.organization?.enableResale;
          return {
            org: o,
            orgResale,
            events: toList<ApiEvent>({ data: (body as { events?: unknown })?.events }),
          };
        })
        .catch(() => ({ org: o, orgResale: undefined as boolean | null | undefined, events: [] as ApiEvent[] })),
    ),
  );
  const seen = new Set<string>();
  const raw = [
    ...toList<ApiEvent>(evRes),
    ...stores.flatMap(({ org, orgResale, events }) =>
      events.map((e) => ({
        ...e,
        organization: { ...e.organization, name: e.organization?.name ?? org.name, enableResale: e.organization?.enableResale ?? orgResale ?? null },
      })),
    ),
  ]
    .filter((e) => (seen.has(e.uuid) ? false : (seen.add(e.uuid), true)) && new Date(e.start).getTime() > Date.now() - 864e5)
    .filter((e) => !GONE.test(`${e.name} ${e.organization?.name ?? ""} ${e.venue?.name ?? ""}`))
    .sort((x, y) => +new Date(x.start) - +new Date(y.start));
  const availabilityChecked = await withGaInventorySoldOut(raw);
  const events: Ev[] = availabilityChecked.map((e) => {
    const tz = e.venue?.timezone;
    const addr = e.venue?.address?.[0];
    const city = [addr?.city, addr?.state].filter(Boolean).map((s, n) => (n === 0 ? String(s).replace(/\b\w/g, (c) => c.toUpperCase()) : String(s).toUpperCase())).join(", ");
    const gaOnly = Boolean(e.seatmap?.ga_only);
    const availability = mapStorefrontEventAvailability({ ...e, venue: e.venue });
    const soldOut = availability.soldOut;
    return {
      id: e.uuid,
      m: Number(formatEventWhen(e.start, tz, "M")),
      d: Number(formatEventWhen(e.start, tz, "D")),
      dow: formatEventWhen(e.start, tz, "ddd"),
      time: formatEventWhen(e.start, tz, "h:mm A"),
      title: e.name,
      venue: e.venue?.name ?? "",
      city,
      p: 0,
      status: availability.status as Status,
      soldOut,
      onSaleLabel: availability.onSaleLabel || undefined,
      kind: gaOnly ? "ga" : "seated",
      slug: e.slug || e.seoUrl || "",
      cat: categoryFor(e.name, `${e.organization?.name ?? ""} ${e.venue?.name ?? ""}`, e),
      href: soldOut ? undefined : eventPurchasePath({ ...e, slug: e.slug ?? undefined, venue: undefined }),
      img: e.image ? imageUrl(e.image, "") : undefined,
    };
  });

  const teams: Org[] = orgs.map((o) => ({
    name: o.name.trim(),
    count: o.upcomingEventsCount ?? 0,
    kind: "team",
    logo: isNmsu(o.name) ? NMSU_LOGO : imageUrl(o.image, "") || undefined,
    accent: o.branding?.primaryColor && o.slug !== "blocktickets" ? `color-mix(in srgb, ${o.branding.primaryColor} 72%, white)` : undefined,
    href: `/${o.slug}`,
  }));
  /* a venue's picture is its own image from the venues endpoint (the one the venue information uses; the API sends it as a list, so the first is taken),
     then the profile image in teams.ts. A venue with neither keeps its initials; a team's logo is never used for a venue. */
  const profileFor = (name: string) => {
    for (const t of Object.values(TEAMS)) {
      const p = t.venueInfo?.[name]?.profile;
      if (p) return p;
    }
    return undefined;
  };
  const venues: Org[] = toList<ApiVenue>(venRes).filter((v) => !GONE.test(String(v.name ?? ""))).map((v) => {
    const name = v.name.trim();
    const logo = imageUrl(Array.isArray(v.image) ? v.image[0] : v.image, "") || (PHOTOS as Record<string, string>)[v.slug] || profileFor(name);
    return { name, count: v.allEvents?.length ?? 0, kind: "venue", href: `/venue/${v.slug}`, logo } as Org;
  });

  /* the portfolio: every active venue and every known team is listed, with 0 events when nothing is on sale (the API only names those with games) */
  const slugOf = (o: Org) => (o.href ?? "").split("/").filter(Boolean).pop() ?? "";
  type AllVenue = { attributes?: { name?: string; slug?: string; isActive?: boolean } };
  for (const v of toList<AllVenue>(allVenRes)) {
    const a = v.attributes; if (!a?.name || !a.slug || a.isActive === false || a.name.includes(":") || GONE.test(a.name)) continue;
    if (!venues.some((x) => slugOf(x) === a.slug)) venues.push({ name: a.name.trim(), count: 0, kind: "venue", href: `/venue/${a.slug}`, logo: (PHOTOS as Record<string, string>)[a.slug] || profileFor(a.name.trim()) } as Org);
  }
  const norm = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const v of venues) v.count = events.filter((e) => norm(e.venue) === norm(v.name)).length; /* the venue endpoints cap their lists at three; the full event list is the real count */
  for (const t of KNOWN) {
    if (t.kind !== "team" || teams.some((x) => norm(x.name).startsWith(norm(t.name).slice(0, 10)) || (t.match && norm(x.name).includes(norm(t.match))))) continue;
    teams.push({ ...t, count: 0, fresh: undefined });
  }

  const rawByUuid = new Map(raw.map((e) => [e.uuid, e]));
  const heroRows = events.filter((row) => {
    const src = row.id ? rawByUuid.get(row.id) : undefined;
    if (!src) return false;
    return isHeroSlideEligible({ ...src, venue: src.venue, soldOut: row.soldOut });
  });
  const featured: Featured[] = heroRows.slice(0, 5).map((e, i) => ({
    a: GRADIENTS[i % GRADIENTS.length][0], b: GRADIENTS[i % GRADIENTS.length][1],
    tag: e.cat, head: e.title, sub: rawByUuid.get(e.id ?? "")?.organization?.name?.trim() ?? e.venue, title: e.title,
    m: e.m, d: e.d, time: e.time, venue: [e.venue, e.city].filter(Boolean).join(", "), price: e.p, img: e.img ?? "", href: e.href ?? "",
  }));

  const data: BrowseData = { events, orgs: [...teams, ...venues], featured };

  const accents = new Map<number, string>();
  const pool = async (n: number, work: (i: number) => Promise<void>) => {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(16, n) }, async () => { while (next < n) await work(next++); }));
  };
  /* a tile's glow follows its picture's dominant colour (the host sends no CORS headers, so the browser could not read the pixels itself). A team's own brand colour stands. */
  await pool(data.orgs.length, async (i) => {
    const o = data.orgs[i];
    if (!o.logo || (o.kind === "team" && o.accent)) return;
    const accent = await accentFrom(o.logo.startsWith("/") ? `${window.location.origin}${o.logo}` : o.logo);
    if (accent) accents.set(i, accent);
  });

  const ready: BrowseData = {
    ...data,
    orgs: data.orgs.map((o, i) => (accents.has(i) ? { ...o, accent: accents.get(i) } : o)),
  };
  onUpdate?.(ready);
  return ready;
}
