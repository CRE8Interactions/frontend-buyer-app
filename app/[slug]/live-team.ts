import { categoryFor } from "../browse/category";
import { accentColor } from "@/lib/accent-color";
import { eventPurchasePath, formatCurrency, formatEventWhen, imageUrl, type ApiImage } from "@/lib/helpers";
import { perUnitAmount } from "@/lib/money";
import { flexPackDisplayPrice, flexPackPriceIncludesTaxesAndFees } from "@/lib/flexPackPrice";
import type { FlexPackQuoteInput } from "@/lib/flexPackFees";
import { withGaInventorySoldOut } from "@/lib/eventSoldOut";
import { isStorefrontResaleEnabled } from "@/lib/heroFeatured";
import { mapStorefrontEventAvailability } from "@/lib/storefrontEventStatus";
import {
  mapStorefrontAccessPasses,
  mergeSeasonPasses,
  mergeVenueSeasonProducts,
  type StorefrontAccessPassTemplate,
} from "./storefrontAccessPasses";
import type { SeasonPass } from "./teams";
import { mapStorefrontPackages, type StorefrontPackage } from "./storefrontPackages";
import { TEAMS, venueSlug, type FlexPack, type Team, type TeamEvent, type VenueInfo } from "./teams";
import { fetchApi } from "@/lib/apiFallback";
import { demoGet as demoServerGet } from "@/lib/demo/server";

/* A team page is the static design (colour, logo, crest, venue photos) filled from the storefront API: the events, the months, the flex packs.
   Slugs the API knows but the design file does not get a generic design drawn from the organisation's own branding. */

type Attraction = { name?: string; primary?: boolean; order?: number; artwork?: ApiImage };
type ApiEvent = {
  id?: string | number; uuid: string; name: string; start: string; status?: string | null; soldOut?: boolean; soldout?: boolean;
  generalOnsale?: string | null; hideGeneralOnsale?: boolean | null; scheduled?: boolean | null; scheduledTime?: string | null;
  enableResale?: boolean | null;
  isGeneralAdmissionOnly?: boolean | null; generalAdmissionOnly?: boolean | null;
  slug?: string | null; seoUrl?: string; shortCode?: string; shortcode?: string;
  seatmap?: { ga_only?: boolean }; attractions?: Attraction[]; image?: ApiImage;
  category?: { name?: string } | null;
  sub_categories?: Array<{ name?: string }> | null;
  venue?: { name?: string; timezone?: string; isGeneralAdmissionOnly?: boolean | null };
};
type ApiAddress = { address_1?: string | null; address_2?: string | null; city?: string | null; state?: string | null; zipcode?: string | null };
type ApiVenue = {
  name: string;
  slug: string;
  uuid?: string;
  banner?: ApiImage;
  image?: ApiImage | ApiImage[];
  capacity?: number;
  timezone?: string;
  address?: ApiAddress[];
};
type ApiFlex = FlexPackQuoteInput & {
  uuid: string;
  name: string;
  description?: string | null;
  start?: string | null;
  end?: string | null;
  venue?: { timezone?: string } | null;
};
export type Storefront = {
  organization: {
    name: string;
    slug?: string;
    image?: ApiImage;
    branding?: { primaryColor?: string; logo?: ApiImage };
    address?: { city?: string; state?: string } | null;
    enableResale?: boolean | null;
  };
  venues: ApiVenue[]; events: ApiEvent[]; flexPacks: ApiFlex[]; packages?: StorefrontPackage[] | null;
  accessPassTemplates?: StorefrontAccessPassTemplate[] | null;
};

/* design files are keyed by their own slug; the API's slug for the same organisation differs */
const DESIGN_FOR: Record<string, string> = { "nm-state-athletics": "nm-state" };

/* Which attraction is the left side of "A vs B" and which is the right. The names in the title decide it, so a game that lists only the opponent as an attraction shows that crest on the opponent's side, not as the home crest; titles that do not read "A vs B" fall back to the API's primary / order flags. */
const norm = (s?: string) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function sides(e: { name: string; attractions?: Attraction[] }) {
  const sorted = [...(e.attractions ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const m = /^(.*?)\s+vs\.?\s+(.*)$/i.exec(e.name);
  if (m) {
    const find = (side: string, not?: Attraction) => sorted.find((a) => { const n = norm(a.name); return a !== not && !!n && (n === side || side.includes(n) || n.includes(side)); });
    const home = find(norm(m[1]));
    const away = find(norm(m[2]), home);
    if (home || away) return { home, away };
  }
  const home = sorted.find((a) => a.primary) ?? sorted[0];
  const away = sorted.find((a) => !a.primary && a.name !== home?.name) ?? sorted.find((a) => a !== home && a.name !== home?.name);
  return { home, away };
}

const base = () => (process.env.NEXT_PUBLIC_API || "").replace(/\/+$/, "");
async function get<T>(path: string): Promise<T | null> {
  if (process.env.NEXT_PUBLIC_DEMO === "true") return demoServerGet<T>(path);
  if (!base()) return null;
  try {
    const res = await fetchApi(base(), path, { next: { revalidate: 60 }, headers: { Accept: "application/json" } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Same source as legacy `VenuePage` — online passes for orgs that own this venue. */
async function fetchVenueOnlineAccessPassTemplates(
  venueUUID: string,
): Promise<StorefrontAccessPassTemplate[]> {
  const trimmed = venueUUID.trim();
  if (!trimmed) return [];
  const res = await get<StorefrontAccessPassTemplate[] | { data?: StorefrontAccessPassTemplate[] }>(
    `/access-pass-templates/get-venue-access-passes?venueUUID=${encodeURIComponent(trimmed)}`,
  );
  return Array.isArray(res) ? res : (res?.data ?? []);
}

function resolveVenueUuidForAccessPasses(
  venues: ApiVenue[] | undefined,
  venueName?: string,
): string | undefined {
  const list = venues ?? [];
  if (venueName) {
    const named = list.find((v) => v.name === venueName);
    if (named?.uuid?.trim()) return named.uuid.trim();
  }
  return list.find((v) => v.uuid?.trim())?.uuid?.trim();
}

async function seasonPassesWithVenueAccessPasses(
  orgSlug: string,
  packagePasses: SeasonPass[],
  venueUUID: string | undefined,
): Promise<SeasonPass[]> {
  if (!venueUUID) return packagePasses;
  const templates = await fetchVenueOnlineAccessPassTemplates(venueUUID);
  return mergeSeasonPasses(packagePasses, mapStorefrontAccessPasses(orgSlug, templates));
}

/** Legacy `VenuePage`: venue packages and online access passes (not org-wide storefront filtering). */
async function fetchVenueOnlinePackages(venueUUID: string): Promise<StorefrontPackage[]> {
  const trimmed = venueUUID.trim();
  if (!trimmed) return [];
  const res = await get<StorefrontPackage[] | { data?: StorefrontPackage[] }>(
    `/packages/get-venue-packages?venueUUID=${encodeURIComponent(trimmed)}`,
  );
  return Array.isArray(res) ? res : (res?.data ?? []);
}

async function venueSeasonPassesFromLegacyApis(
  orgSlug: string,
  venueUUID: string | undefined,
): Promise<SeasonPass[]> {
  if (!venueUUID) return [];
  const [packages, accessTemplates] = await Promise.all([
    fetchVenueOnlinePackages(venueUUID),
    fetchVenueOnlineAccessPassTemplates(venueUUID),
  ]);
  return mergeVenueSeasonProducts(
    mapStorefrontPackages(orgSlug, packages),
    mapStorefrontAccessPasses(orgSlug, accessTemplates),
  );
}

function uniqueVenueUuids(venues: ApiVenue[] | undefined): string[] {
  return [...new Set((venues ?? []).map((v) => v.uuid?.trim()).filter(Boolean))] as string[];
}

/** Legacy org storefront when the schedule is empty: union packages + access passes from every venue. */
async function orgSeasonPassesFromAllVenueLegacyApis(
  orgSlug: string,
  venues: ApiVenue[] | undefined,
): Promise<SeasonPass[]> {
  const batches = await Promise.all(
    uniqueVenueUuids(venues).map((uuid) => venueSeasonPassesFromLegacyApis(orgSlug, uuid)),
  );
  return batches.reduce((acc, batch) => mergeVenueSeasonProducts(acc, batch), [] as SeasonPass[]);
}

async function orgFlexFromAllVenueLegacyApis(
  teamSlug: string,
  venues: ApiVenue[] | undefined,
): Promise<FlexPack[]> {
  const byUuid = new Map<string, ApiFlex>();
  for (const venueUuid of uniqueVenueUuids(venues)) {
    for (const row of await fetchVenueOnlineFlexPacks(venueUuid)) {
      const id = row.uuid?.trim();
      if (id && !byUuid.has(id)) byUuid.set(id, row);
    }
  }
  return mapApiFlexPacks(teamSlug, [...byUuid.values()]);
}

function mapApiFlexPacks(teamSlug: string, rows: ApiFlex[] | null | undefined): FlexPack[] {
  return (rows ?? [])
    .filter((f) => f.gameTickets && f.price)
    .map((f) => {
      const count = Number(f.gameTickets);
      const display = flexPackDisplayPrice(f);
      const each = count > 0 ? perUnitAmount(display, count) : 0;
      return {
        uuid: f.uuid,
        count,
        price: formatCurrency(display),
        each,
        priceIncludesTaxesAndFees: flexPackPriceIncludesTaxesAndFees(f),
        href: `/${teamSlug}/flex-pack/${f.uuid}`,
        name: f.name?.trim() || undefined,
        desc: f.description && f.description !== "None" ? f.description.trim() : undefined,
        start: f.start ?? undefined,
        end: f.end ?? undefined,
      };
    });
}

/** Legacy `VenuePage` uses `getVenueFlexPacks` (query param is venue uuid; old clients sometimes pass venue id). */
async function fetchVenueOnlineFlexPacks(venueKey: string): Promise<ApiFlex[]> {
  const trimmed = venueKey.trim();
  if (!trimmed) return [];
  const res = await get<ApiFlex[] | { data?: ApiFlex[] }>(
    `/flex-pack/get-venue-flex-packs?venueUUID=${encodeURIComponent(trimmed)}`,
  );
  return Array.isArray(res) ? res : (res?.data ?? []);
}

async function venueFlexFromLegacyApi(
  teamSlug: string,
  venueUUID?: string,
  venueId?: string | number,
): Promise<FlexPack[]> {
  const keys = [
    ...new Set(
      [venueUUID?.trim(), venueId != null ? String(venueId) : ""].filter((k): k is string => !!k),
    ),
  ];
  for (const key of keys) {
    const rows = await fetchVenueOnlineFlexPacks(key);
    if (rows.length) return mapApiFlexPacks(teamSlug, rows);
  }
  return [];
}

/** Design URL slugs (nm-state) vs API slugs (nm-state-athletics) both resolve the same storefront. */
function storefrontSlugCandidates(slug: string): string[] {
  const key = slug.toLowerCase();
  const designKey = DESIGN_FOR[key] ?? key;
  const linkedApiSlugs = Object.keys(DESIGN_FOR).filter((k) => DESIGN_FOR[k] === designKey);
  return [...new Set([slug, designKey, ...linkedApiSlugs])];
}

async function fetchStorefront(slug: string): Promise<{ sf: Storefront; requestSlug: string } | null> {
  for (const candidate of storefrontSlugCandidates(slug)) {
    const sf = await get<Storefront>(`/organizations/storefront/${encodeURIComponent(candidate)}`);
    if (sf?.organization) return { sf, requestSlug: candidate };
  }
  return null;
}

function catalogSlugForStorefront(requestSlug: string, org?: Storefront["organization"]): string {
  const design = TEAMS[DESIGN_FOR[requestSlug.toLowerCase()] ?? requestSlug.toLowerCase()];
  return design?.slug ?? org?.slug?.trim() ?? requestSlug;
}

type VenueUpcoming = {
  id?: number | string;
  uuid?: string;
  name?: string;
  slug?: string;
  allEvents?: { organization?: { slug?: string } | null }[];
};

/** Legacy venue pages resolve the venue record the same way (`VenuePage` → upcoming-events). */
async function fetchVenueUpcoming(venueUrlSlug: string): Promise<VenueUpcoming | null> {
  const trimmed = venueUrlSlug.trim();
  if (!trimmed) return null;
  return get<VenueUpcoming>(`/venues/${encodeURIComponent(trimmed)}/upcoming-events`);
}

/* the slug of the organisation a flex pack belongs to, so a pack reached by a venue address can still be drawn as that team's page */
export async function flexPackOrgSlug(uuid: string) {
  type Pack = { organization?: { slug?: string } | null };
  const d = await get<Pack | Pack[] | { flexPack?: Pack }>(`/flex-pack/get-flex-pack?uuid=${encodeURIComponent(uuid)}`);
  const one = Array.isArray(d) ? d[0] : d && "flexPack" in d ? d.flexPack : (d as Pack | null);
  return one?.organization?.slug ?? null;
}

/* the same for an access pass: the small template record, never the heavy package payload */
export async function accessPassOrgSlug(uuid: string) {
  type Pass = { organization?: { slug?: string } | null };
  const d = await get<Pass | Pass[]>(`/access-pass-templates/get-access-pass?uuid=${encodeURIComponent(uuid)}`);
  const one = Array.isArray(d) ? d[0] : d;
  return one?.organization?.slug ?? null;
}

/* "FIU" stays FIU; a longer single word gives its first two letters; two or more words give the first letters of the first two */
const initials = (n: string) => {
  const w = n.split(/\s+/).filter((x) => /^[A-Za-z]/.test(x) && !/^(of|the|and|at)$/i.test(x));
  if (w.length === 1) return (w[0].length <= 4 ? w[0] : w[0].slice(0, 2)).toUpperCase();
  return w.slice(0, 2).map((x) => x[0].toUpperCase()).join("");
};
const MONTH = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export async function loadTeam(slug: string): Promise<Team | null> {
  const hit = await fetchStorefront(slug);
  const design = TEAMS[DESIGN_FOR[slug.toLowerCase()] ?? slug.toLowerCase()];
  if (!hit) return design ?? null;
  const { sf, requestSlug } = hit;
  const teamSlug = catalogSlugForStorefront(requestSlug, sf.organization);

  const org = sf.organization;
  const orgName = org.name.trim();
  const events = await withGaInventorySoldOut([...sf.events].sort((a, b) => +new Date(a.start) - +new Date(b.start)));
  /* From-prices are not loaded here (no per-event offers calls); schedule rows hide price when p is 0. */
  const year0 = events.length ? Number(formatEventWhen(events[0].start, events[0].venue?.timezone, "YYYY")) : new Date().getFullYear();
  const months: Record<number, string> = {};

  /* each opponent logo is read once for its accent colour, which themes that side of the stage */
  const arts = events.map((e) => { const { away } = sides(e); return away?.artwork ? imageUrl(away.artwork, "") : ""; });
  const oppColors = await Promise.all(arts.map((u) => (u ? accentColor(u) : Promise.resolve(undefined))));
  const list: TeamEvent[] = events.map((e, i) => {
    const tz = e.venue?.timezone;
    const mo = Number(formatEventWhen(e.start, tz, "M"));
    const yr = Number(formatEventWhen(e.start, tz, "YYYY"));
    const m = mo + 12 * (yr - year0);
    months[m] = `${MONTH[mo]} ${yr}`;
    const { home, away } = sides(e);
    const oppArt = away?.artwork ? imageUrl(away.artwork, "") : "";
    const availability = mapStorefrontEventAvailability({ ...e, venue: e.venue });
    const soldOut = availability.soldOut;
    const resaleEnabled = isStorefrontResaleEnabled({ ...e, organization: org });
    return {
      id: e.uuid,
      m, d: Number(formatEventWhen(e.start, tz, "D")), dow: formatEventWhen(e.start, tz, "ddd"), time: formatEventWhen(e.start, tz, "h:mm A"),
      sport: categoryFor(e.name, `${orgName} ${e.venue?.name ?? ""}`, {
        category: e.category,
        sub_categories: e.sub_categories,
      }),
      title: e.name, venue: e.venue?.name ?? "", p: 0,
      status: availability.status,
      soldOut,
      resaleEnabled,
      onSaleLabel: availability.onSaleLabel || undefined,
      href: soldOut
        ? ""
        : eventPurchasePath({
            ...e,
            slug: e.slug ?? undefined,
            venue: e.venue ? { isGeneralAdmissionOnly: e.venue.isGeneralAdmissionOnly ?? undefined } : undefined,
            isGeneralAdmissionOnly: e.isGeneralAdmissionOnly ?? undefined,
            generalAdmissionOnly: e.generalAdmissionOnly ?? undefined,
          }),
      opp: oppArt || undefined, homeArt: home?.artwork ? imageUrl(home.artwork, "") || undefined : undefined, oppColor: oppColors[i], mono: initials(away?.name ?? (/\svs\.?\s/i.test(e.name) ? e.name.replace(/^.*?\svs\.?\s+/i, "") : e.name)),
    };
  });

  /* a game whose home side has no artwork of its own borrows the one the org's other games use most, so the home crest stays a square and is never the wide logo */
  const tally = new Map<string, number>();
  list.forEach((e) => { if (e.homeArt) tally.set(e.homeArt, (tally.get(e.homeArt) ?? 0) + 1); });
  const commonHome = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (commonHome) list.forEach((e) => { if (!e.homeArt && /\svs\.?\s/i.test(e.title)) e.homeArt = commonHome; });

  const storefrontPasses = mergeVenueSeasonProducts(
    mapStorefrontPackages(teamSlug, sf.packages),
    mapStorefrontAccessPasses(teamSlug, sf.accessPassTemplates ?? []),
  );
  let passes: SeasonPass[];
  let flex = mapApiFlexPacks(teamSlug, sf.flexPacks ?? []);
  if (list.length === 0) {
    passes = mergeVenueSeasonProducts(
      storefrontPasses,
      await orgSeasonPassesFromAllVenueLegacyApis(teamSlug, sf.venues),
    );
    if (!flex.length) flex = await orgFlexFromAllVenueLegacyApis(teamSlug, sf.venues);
  } else {
    passes = await seasonPassesWithVenueAccessPasses(
      teamSlug,
      storefrontPasses,
      resolveVenueUuidForAccessPasses(sf.venues),
    );
  }

  const venueInfo: Record<string, VenueInfo> = { ...(design?.venueInfo ?? {}) };
  for (const v of sf.venues ?? []) {
    const banner = v.banner ? imageUrl(v.banner, "") : "";
    const pic = imageUrl(Array.isArray(v.image) ? v.image[0] : v.image, "");
    const a = v.address?.[0];
    const street = [a?.address_1, a?.address_2].filter(Boolean).join(" ");
    const address = [street, a?.city, [a?.state?.toUpperCase(), a?.zipcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    venueInfo[v.name] = { ...(banner && !venueInfo[v.name]?.banner ? { banner } : {}), ...(pic ? { photo: pic } : {}), ...(address ? { address } : {}), ...(v.timezone ? { tz: v.timezone } : {}), ...(venueInfo[v.name] ?? {}) };
  }

  const logo = imageUrl(org.branding?.logo ?? org.image, "/blocktickets-logo.svg");
  const home = sf.venues?.[0];
  const city = [org.address?.city, org.address?.state].filter(Boolean).join(", ");
  return {
    slug: teamSlug,
    name: orgName,
    city: city || design?.city || "",
    color: design?.color ?? org.branding?.primaryColor ?? "#1f419c",
    logo: design?.logo ?? logo,
    logoWide: design?.logoWide,
    crest: design?.crest ?? logo,
    photo: design?.photo ?? (home?.banner ? imageUrl(home.banner, logo) : logo),
    venueHref: home ? `/venue/${home.slug}` : design?.venueHref ?? "",
    venueInfo,
    months,
    featured: [],
    events: list,
    passes,
    flex,
  };
}

/* A venue page is its organisation's storefront narrowed to that venue. The venue comes from the on-sale list (by the API's slug, or by its name as the
   team page links it); its organisation is the one its events name, else the design file that lists the venue. Null when no organisation can be found: the page is a 404, never another team's. */
export async function loadVenue(slug: string) {
  const want = slug.toLowerCase().replace(/\/+$/, "");
  type OnSale = {
    name: string;
    slug: string;
    uuid?: string;
    id?: number | string;
    allEvents?: { organization?: { slug?: string } | null }[];
  };
  const upcoming =
    (await fetchVenueUpcoming(want)) ??
    (slug !== want ? await fetchVenueUpcoming(slug) : null);
  const res = await get<OnSale[] | { data?: OnSale[] }>("/venues/find-on-sale");
  const live = (Array.isArray(res) ? res : res?.data ?? []).find((v) => v.slug?.toLowerCase() === want || venueSlug(v.name) === want);
  const named = (n: string) => venueSlug(n) === want || n === live?.name.trim();
  const design = Object.values(TEAMS).find((t) => t.events.some((e) => named(e.venue)));
  const orgSlugFromEvents =
    live?.allEvents?.find((e) => e.organization?.slug)?.organization?.slug ??
    upcoming?.allEvents?.find((e) => e.organization?.slug)?.organization?.slug;
  const storefrontSeed =
    orgSlugFromEvents ?? design?.slug ?? (design && Object.keys(DESIGN_FOR).find((k) => DESIGN_FOR[k] === design.slug));
  const storefrontHit = storefrontSeed ? await fetchStorefront(storefrontSeed) : null;
  const orgSlug = storefrontHit
    ? catalogSlugForStorefront(storefrontHit.requestSlug, storefrontHit.sf.organization)
    : design?.slug;
  const team = orgSlug ? await loadTeam(orgSlug) : null;
  const name = upcoming?.name?.trim() ?? live?.name.trim() ?? design?.events.find((e) => named(e.venue))?.venue;
  if (!team || !name || !orgSlug) return null;
  const venueUuid =
    upcoming?.uuid?.trim() ||
    live?.uuid?.trim() ||
    resolveVenueUuidForAccessPasses(storefrontHit?.sf.venues, name);
  const passes = await venueSeasonPassesFromLegacyApis(team.slug, venueUuid);
  const flex = await venueFlexFromLegacyApi(team.slug, venueUuid, upcoming?.id ?? live?.id);
  const canonicalSlug = upcoming?.slug?.trim().toLowerCase() ?? live?.slug?.trim().toLowerCase() ?? want;
  return {
    team: { ...team, passes, flex },
    name,
    slug: canonicalSlug,
    info: team.venueInfo?.[name] ?? {},
    events: team.events.filter((e) => e.venue === name),
  };
}

/* the slug of the organisation a fundraiser belongs to, so a campaign reached without the team in its address (/fundraise/...) is still drawn as that team's page */
export async function campaignOrgSlug(campaignSlug: string, organizationUUID?: string) {
  type Res = { campaign?: { organizationSlug?: string; organization?: { slug?: string } | null } };
  const q = organizationUUID ? `?organizationUUID=${encodeURIComponent(organizationUUID)}` : "";
  const d = await get<Res>(`/fundraising-campaigns/public/${encodeURIComponent(campaignSlug)}${q}`);
  return d?.campaign?.organizationSlug ?? d?.campaign?.organization?.slug ?? null;
}
