import { ALL, VENUES } from "@/app/browse/data";
import { TEAMS, venueSlug } from "@/app/[slug]/teams";
import { demoSlug, templateCode, snapOf, GA_CODE, SEATED_CODE, HOCKEY_CODE, SNAPSHOTS } from "./href";

export { GA_CODE, SEATED_CODE, HOCKEY_CODE, SNAPSHOTS, snapOf };

/* The demo's games: every game of the static browse index and of the NM State schedule, once each. Each is drawn from the snapshot of its venue (href.ts), with its own
   name, team, venue, date and time laid over it, so Browse, Search and every team page list the same games and each opens on the right page. */
export type DemoEv = { title: string; venue: string; city: string; m: number; d: number; time: string; sport: string; team: string; slug: string; price: number };
const TEAM_OF: Record<string, string> = { "mesa-ridge-rockets": "Mesa Ridge Rockets", "nm-state": "NM State Athletics", "niagara-icedogs": "Niagara IceDogs Hockey Club" };

export function demoEvents(): DemoEv[] {
  const out = new Map<string, DemoEv>();
  for (const e of ALL) { const slug = demoSlug(e.title, e.m, e.d); out.set(slug, { title: e.title, venue: e.venue, city: e.city, m: e.m, d: e.d, time: e.time, sport: e.cat, team: TEAM_OF[e.slug] ?? "NM State Athletics", slug, price: e.p }); }
  for (const e of TEAMS["nm-state"].events) { const slug = demoSlug(e.title, e.m, e.d); if (!out.has(slug)) out.set(slug, { title: e.title, venue: e.venue, city: "Las Cruces, NM", m: e.m, d: e.d, time: e.time, sport: e.sport, team: "NM State Athletics", slug, price: e.p }); }
  return [...out.values()].sort((a, b) => a.m - b.m || a.d - b.d);
}
export const demoEventBySlug = (slug: string) => demoEvents().find((e) => e.slug === slug);

/** Stable id per demo game (browse dedupes and prices by uuid). */
export const demoEventUuid = (e: DemoEv) => `demo-evt-${e.slug}`;

export function demoOfferCodeForUuid(uuid: string): string | undefined {
  const ev = demoEvents().find((e) => demoEventUuid(e) === uuid);
  return ev ? templateCode(ev.venue) : undefined;
}

const orgOf = (team: string) => VENUES.find((v) => v.name === team);
/** the start as UTC, from the local clock time of the venue (daylight saving from March to October) */
function startOf(e: DemoEv) {
  const year = e.m > 12 ? 2027 : 2026, month = ((e.m - 1) % 12) + 1;
  const [, h, mi, ap] = /(\d+):(\d+)\s*(AM|PM)/i.exec(e.time) ?? ["", "7", "00", "PM"];
  const hour = (Number(h) % 12) + (/pm/i.test(ap) ? 12 : 0);
  const east = /, ON$/.test(e.city), dst = month >= 3 && month <= 10;
  const off = east ? (dst ? 4 : 5) : dst ? 6 : 7;
  return { start: new Date(Date.UTC(year, month - 1, e.d, hour + off, Number(mi))), tz: east ? (dst ? "EDT" : "EST") : dst ? "MDT" : "MST" };
}

/* the snapshots are API responses: loose JSON, laid over field by field */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = { event?: Record<string, any> };
/** the snapshot of the game's venue with the game's own name, team, venue and date laid over it */
export function buildEvent(base: Json, e: DemoEv): Json {
  const ev = base.event ?? {};
  const { start, tz } = startOf(e);
  const org = orgOf(e.team);
  const logo = org?.logo ? { url: org.logo } : undefined;
  const sides = /^(.*?)\s+vs\.?\s+(.*)$/i.exec(e.title);
  const state = /([A-Z]{2})$/.exec(e.city)?.[1] ?? "";
  const city = e.city.replace(/,\s*[A-Z]{2}$/, "");
  const v = ev.venue ?? {};
  return { ...base, event: {
    ...ev, name: e.title, seoUrl: e.slug, slug: null, start: start.toISOString(), doorsOpen: new Date(+start - 3600_000).toISOString(),
    image: logo ?? ev.image,
    organization: { ...(ev.organization ?? {}), name: e.team, slug: undefined, image: logo ?? ev.organization?.image, branding: { ...(ev.organization?.branding ?? {}), ...(logo ? { logo } : {}), ...(org?.accent ? { primaryColor: org.accent } : {}) } },
    venue: { ...v, name: e.venue, slug: venueSlug(e.venue), timezone: tz, address: [{ ...(v.address?.[0] ?? {}), address_1: "", city, state }] },
    attractions: sides
      ? [{ id: 9001, name: sides[1].trim(), primary: true, order: 1, artwork: logo }, { id: 9002, name: sides[2].trim(), primary: false, order: 2 }]
      : [{ id: 9001, name: e.title, primary: true, order: 1, artwork: logo }],
  } };
}

/** the game list as the browse and search pages read it from the API */
export function demoBrowseList(bases: Record<string, Json>) {
  return demoEvents().map((e, i) => {
    const code = templateCode(e.venue);
    const ev = buildEvent(bases[code], e).event!;
    return {
      uuid: demoEventUuid(e),
      name: ev.name,
      display_start_time: true,
      shortCode: code,
      seoUrl: e.slug,
      slug: null,
      eventVisibility: "2026-03-01T19:00:00.000Z",
      realDoorsOpen: null,
      doorsOpen: ev.doorsOpen,
      start: ev.start,
      id: 2000 + i,
      organization: ev.organization,
      venue: ev.venue,
      image: ev.image,
      attractions: ev.attractions,
      seatmap: { ga_only: code === GA_CODE },
      summary: null,
    };
  });
}

type Org = { slug: string; name: string; image?: unknown; [k: string]: unknown };
/** every team of the browse index, with its games counted; teams with no game on sale stay in the list */
export function demoOrgs(base: Org[]) {
  const evs = demoEvents();
  const tpl = base[0];
  return VENUES.filter((v) => v.kind === "team").map((t) => {
    const found = base.find((o) => o.name.trim() === t.name) ?? { ...tpl, name: t.name, slug: (t.href ?? "").replace(/^\//, "") || t.name.toLowerCase().replace(/\W+/g, "-"), uuid: `demo-${t.name}` };
    const mine = evs.filter((e) => e.team === t.name);
    const next = mine[0];
    return {
      ...found,
      name: t.name,
      image: t.logo ? { url: t.logo } : found.image,
      branding: t.accent ? { primaryColor: t.accent } : (found as { branding?: { primaryColor?: string } }).branding,
      upcomingEventsCount: mine.length,
      hasPackagesOnSale: mine.length > 0,
      hasFlexPacksOnSale: false,
      nextEvent: next ? { name: next.title, start: startOf(next).start.toISOString(), slug: null, seoUrl: next.slug, shortCode: templateCode(next.venue) } : null,
    };
  });
}

type BrowseEvent = ReturnType<typeof demoBrowseList>[number];

/** Storefront payload for one org slug (browse merges these schedules with /events/on-sale). */
export function demoStorefront(slug: string, bases: Record<string, Json>, orgsBase: Org[]) {
  const orgs = demoOrgs(orgsBase);
  const org = orgs.find((o) => o.slug === slug);
  if (!org) return null;
  const events = demoBrowseList(bases).filter((e) => e.organization?.name === org.name);
  const venueRows = events.map((e) => e.venue).filter(Boolean) as { name: string; slug?: string }[];
  const venues = [...new Map(venueRows.map((v) => [v.name, v])).values()];
  return {
    organization: { name: org.name, image: org.image, slug: org.slug, branding: (org as { branding?: { primaryColor?: string } }).branding },
    venues,
    events,
    flexPacks: [],
    packages:
      slug === "ogden-raptors"
        ? [
            {
              uuid: "demo-season-pkg",
              name: "Raptors season seats",
              price: 320,
              category: { name: "Baseball" },
              start: "2026-04-01T19:00:00-06:00",
              end: "2026-09-01T19:00:00-06:00",
              venue: { name: "Lindsey Sports Complex", timezone: "America/Denver" },
            },
          ]
        : [],
  };
}

/** Venues with on-sale events (browse venues rail). */
export function demoVenuesFindOnSale(bases: Record<string, Json>) {
  const events = demoBrowseList(bases);
  const bySlug = new Map<string, { name: string; slug: string; allEvents: BrowseEvent[]; image?: { url: string } }>();
  for (const e of events) {
    const name = e.venue?.name?.trim();
    if (!name) continue;
    const slug = e.venue?.slug ?? venueSlug(name);
    const listed = VENUES.find((v) => v.kind === "venue" && v.name === name);
    const row = bySlug.get(slug) ?? { name, slug, allEvents: [] as BrowseEvent[], image: listed?.logo ? { url: listed.logo } : profileImage(name) };
    row.allEvents.push(e);
    bySlug.set(slug, row);
  }
  for (const v of VENUES.filter((o) => o.kind === "venue")) {
    const slug = venueSlug(v.name);
    if (!bySlug.has(slug)) {
      bySlug.set(slug, { name: v.name, slug, allEvents: [] as BrowseEvent[], image: v.logo ? { url: v.logo } : undefined });
    } else if (v.logo && !bySlug.get(slug)!.image) {
      bySlug.get(slug)!.image = { url: v.logo };
    }
  }
  return [...bySlug.values()];
}

function profileImage(name: string): { url: string } | undefined {
  for (const t of Object.values(TEAMS)) {
    const p = t.venueInfo?.[name]?.profile;
    if (p) return { url: p };
  }
  return undefined;
}

/** Full venue directory (Strapi list shape for browse portfolio merge). */
export function demoAllVenues() {
  return VENUES.filter((v) => v.kind === "venue").map((v) => ({
    attributes: { name: v.name, slug: venueSlug(v.name), isActive: true },
  }));
}
